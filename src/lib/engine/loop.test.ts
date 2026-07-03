import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAutomation, resumeAutomation } from "./index";
import { prisma } from "../db";

vi.mock("../db", () => ({
  prisma: {
    automation: {
      findUnique: vi.fn(),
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

describe("Engine - Loop Support", () => {
  const mockAutomation = {
    id: "auto-loop",
    userId: "user-1",
    active: true,
    triggerJson: JSON.stringify({ type: "webhook" }),
    user: {
      id: "user-1",
      tier: "free",
      anthropicKey: null,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.execution.create as any).mockResolvedValue({ id: "exec-1" });
  });

  it("should execute a simple loop over a static array", async () => {
    const automation = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "A, B, C",
            loop_actions: [{ type: "log", params: { message: "Item: {loop_item}" } }],
          },
        },
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(automation);

    const result = await runAutomation("auto-loop", {});

    expect(result.status).toBe("success");
    // Steps: 1 (loop start) + 3 (logs) = 4
    expect(result.steps.length).toBe(4);
    expect(result.steps[1].detail).toBe("Item: A");
    expect(result.steps[2].detail).toBe("Item: B");
    expect(result.steps[3].detail).toBe("Item: C");
  });

  it("should handle nested loops and variable interpolation", async () => {
    const automation = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: [1, 2],
            loop_actions: [
              {
                type: "loop",
                params: {
                  items: ["X", "Y"],
                  loop_actions: [{ type: "log", params: { message: "{loop_item}-{loop_index}" } }],
                },
              },
            ],
          },
        },
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(automation);

    const result = await runAutomation("auto-loop", {});

    expect(result.status).toBe("success");
    // Loop1 Start, Loop2 Start (i=0), Log(X, i=0), Log(Y, i=1), Loop2 Start (i=1), Log(X, i=0), Log(Y, i=1)
    expect(result.steps.length).toBe(7);
    expect(result.steps[2].detail).toBe("X-0");
    expect(result.steps[3].detail).toBe("Y-1");
    expect(result.steps[5].detail).toBe("X-0");
    expect(result.steps[6].detail).toBe("Y-1");
  });

  it("should pause and resume correctly inside a loop", async () => {
    const automation = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: ["Alice", "Bob"],
            loop_actions: [
              { type: "log", params: { message: "Hello {loop_item}" } },
              { type: "wait_for_approval", params: { to: "admin@test.com" } },
              { type: "log", params: { message: "Approved {loop_item}" } },
            ],
          },
        },
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(automation);

    // 1. Initial Run - should pause at item 0 (Alice)
    const runResult = await runAutomation("auto-loop", {});
    expect(runResult.status).toBe("waiting");
    // Loop Start, Log (Alice), Wait (Alice)
    expect(runResult.steps.length).toBe(3);
    expect(runResult.steps[1].detail).toBe("Hello Alice");

    const execution = {
      id: "exec-1",
      status: "waiting",
      resumeToken: "token-123",
      pausedPath: (prisma.execution.update as any).mock.calls[0][0].data.pausedPath,
      inputJson: JSON.stringify({}),
      logJson: (prisma.execution.update as any).mock.calls[0][0].data.logJson,
      automation: automation,
    };
    (prisma.execution.findUnique as any).mockResolvedValue(execution);

    // 2. Resume - should finish Alice and then pause at Bob
    const resumeResult = await resumeAutomation("exec-1", "token-123");
    expect(resumeResult.status).toBe("waiting");
    // Loop Start, Log (Alice), Approved (Alice), Log (Alice), Log (Bob), Wait (Bob)
    expect(resumeResult.steps.length).toBe(6);
    expect(resumeResult.steps[2].detail).toBe("Aprovação recebida manualmente");
    expect(resumeResult.steps[3].detail).toBe("Approved Alice");
    expect(resumeResult.steps[4].detail).toBe("Hello Bob");
    expect(resumeResult.steps[5].status).toBe("paused");

    // 3. Final Resume - should finish Bob
    const finalExecution = {
      ...execution,
      logJson: (prisma.execution.update as any).mock.calls[1][0].data.logJson,
      pausedPath: (prisma.execution.update as any).mock.calls[1][0].data.pausedPath,
    };
    (prisma.execution.findUnique as any).mockResolvedValue(finalExecution);

    const finalResult = await resumeAutomation("exec-1", "token-123");
    expect(finalResult.status).toBe("success");
    expect(finalResult.steps.length).toBe(7);
    expect(finalResult.steps[6].detail).toBe("Approved Bob");
  });
});
