import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAutomation, resumeAutomation } from "./index";
import { prisma } from "../db";
import { runAction } from "./actions";

vi.mock("../db", () => ({
  prisma: {
    automation: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    execution: {
      count: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      findUnique: vi.fn(),
    },
  },
}));

vi.mock("../integrations", () => ({
  loadUserIntegrations: vi.fn().mockResolvedValue({}),
}));

vi.mock("../capture-form-crm", () => ({
  captureFormToCrm: vi.fn().mockResolvedValue({}),
}));

vi.mock("../anthropic", () => ({
  resolveApiKey: vi.fn().mockReturnValue("mock-api-key"),
}));

vi.mock("../tiers", () => ({
  getTier: vi.fn().mockReturnValue({ maxExecutionsPerMonth: 100, name: "Free" }),
  startOfMonth: vi.fn().mockReturnValue(new Date()),
}));

vi.mock("./actions", async (importOriginal) => {
  const actual = await importOriginal() as any;
  return {
    ...actual,
    runAction: vi.fn(),
    parseLoopItems: (input: any) => {
      if (Array.isArray(input)) return input;
      if (typeof input === "string") {
        if (input.startsWith("[") && input.endsWith("]")) {
          try { return JSON.parse(input); } catch (e) {}
        }
        return input.split(",").map(s => s.trim()).filter(Boolean);
      }
      return input ? [input] : [];
    }
  };
});

describe("Loop Action Engine Integration", () => {
  const mockUser = {
    id: "user-1",
    tier: "free",
    anthropicKey: null,
  };

  const mockAutomation = {
    id: "auto-1",
    userId: "user-1",
    active: true,
    triggerJson: JSON.stringify({ type: "webhook" }),
    user: mockUser,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should execute a simple loop with multiple items", async () => {
    const actions = [
      {
        type: "loop",
        label: "My Loop",
        params: {
          items: "item1, item2, item3",
          loop_actions: [
            { type: "log", params: { message: "Current: {loop_item}" } }
          ]
        }
      }
    ];

    (prisma.automation.findUnique as any).mockResolvedValue({
      ...mockAutomation,
      actionsJson: JSON.stringify(actions),
    });
    (prisma.execution.create as any).mockResolvedValue({ id: "exec-1" });

    // Mock runAction for the loop itself
    (runAction as any).mockImplementation(async (action: any, ctx: any) => {
      if (action.type === "loop") {
        return {
          action: "loop",
          label: action.label,
          status: "success",
          detail: "Starting loop",
          output: { items: ["item1", "item2", "item3"] }
        };
      }
      if (action.type === "log") {
        // Simple interpolation mock for the test
        const msg = action.params.message.replace("{loop_item}", ctx.data.loop_item);
        return { action: "log", label: "Log", status: "success", detail: msg };
      }
      return { status: "success" };
    });

    const result = await runAutomation("auto-1", {});

    expect(result.status).toBe("success");
    // 1 loop start + 3 logs = 4 steps
    expect(result.steps).toHaveLength(4);
    expect(result.steps[1].detail).toBe("Current: item1");
    expect(result.steps[2].detail).toBe("Current: item2");
    expect(result.steps[3].detail).toBe("Current: item3");
  });

  it("should support nested loops", async () => {
    const actions = [
      {
        type: "loop",
        params: {
          items: "A, B",
          loop_actions: [
            {
              type: "loop",
              params: {
                items: "1, 2",
                loop_actions: [
                  { type: "log", params: { message: "{loop_item}" } }
                ]
              }
            }
          ]
        }
      }
    ];

    (prisma.automation.findUnique as any).mockResolvedValue({
      ...mockAutomation,
      actionsJson: JSON.stringify(actions),
    });
    (prisma.execution.create as any).mockResolvedValue({ id: "exec-1" });

    (runAction as any).mockImplementation(async (action: any, ctx: any) => {
      if (action.type === "loop") {
        const items = action.params.items.split(",").map((s: string) => s.trim());
        return { action: "loop", status: "success", detail: "Loop", output: { items } };
      }
      return { action: action.type, status: "success", detail: ctx.data.loop_item };
    });

    const result = await runAutomation("auto-1", {});

    expect(result.status).toBe("success");
    // OuterLoop(1) + [ InnerLoop(1) + Logs(2) ] * 2 = 1 + 6 = 7 steps
    expect(result.steps).toHaveLength(7);

    // Log details should be the items from the inner loops
    const logs = result.steps.filter(s => s.action === "log");
    expect(logs.map(l => l.detail)).toEqual(["1", "2", "1", "2"]);
  });

  it("should pause and resume within a loop", async () => {
    const actions = [
      {
        type: "loop",
        params: {
          items: "X, Y",
          loop_actions: [
            { type: "wait_for_approval", params: { to: "test@test.com" } },
            { type: "log", params: { message: "Approved {loop_item}" } }
          ]
        }
      }
    ];

    (prisma.automation.findUnique as any).mockResolvedValue({
      ...mockAutomation,
      actionsJson: JSON.stringify(actions),
    });

    let currentExec: any = {
      id: "exec-1",
      status: "running",
      inputJson: JSON.stringify({}),
      automation: { ...mockAutomation, actionsJson: JSON.stringify(actions) }
    };

    (prisma.execution.create as any).mockResolvedValue(currentExec);
    (prisma.execution.findUnique as any).mockImplementation(() => currentExec);
    (prisma.execution.update as any).mockImplementation((args: any) => {
      currentExec = { ...currentExec, ...args.data };
      return currentExec;
    });

    (runAction as any).mockImplementation(async (action: any, ctx: any) => {
      if (action.type === "loop") {
        return { action: "loop", status: "success", detail: "Loop", output: { items: ["X", "Y"] } };
      }
      if (action.type === "wait_for_approval") {
        return { action: "wait_for_approval", status: "paused", detail: "Waiting" };
      }
      return { action: "log", status: "success", detail: "Log " + ctx.data.loop_item };
    });

    // 1. First run - should pause on first item's approval
    const run1 = await runAutomation("auto-1", {});
    expect(run1.status).toBe("waiting");
    // Step index 0 is loop, step index 1 is wait_for_approval
    expect(currentExec.pausedPath).toBe("0.loop_actions.0.0");
    expect(run1.steps).toHaveLength(2);

    // 2. Resume - should complete first item and pause on second item's approval
    const run2 = await resumeAutomation("exec-1", currentExec.resumeToken);
    expect(run2.status).toBe("waiting");
    expect(currentExec.pausedPath).toBe("0.loop_actions.1.0");
    // Should have: [loop, approval(success), log, approval(paused)]
    expect(run2.steps).toHaveLength(4);
    expect(run2.steps[2].detail).toBe("Log X");

    // 3. Resume again - should complete everything
    const run3 = await resumeAutomation("exec-1", currentExec.resumeToken);
    expect(run3.status).toBe("success");
    expect(currentExec.pausedPath).toBeNull();
    // Should have: [loop, approval, log, approval(success), log]
    expect(run3.steps).toHaveLength(5);
    expect(run3.steps[4].detail).toBe("Log Y");
  });
});
