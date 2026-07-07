import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAutomation, resumeAutomation } from "./index";
import { prisma } from "../db";
import { loadUserIntegrations } from "../integrations";

vi.mock("../db", () => ({
  prisma: {
    automation: {
      findUnique: vi.fn(),
    },
    execution: {
      count: vi.fn(),
      create: vi.fn().mockResolvedValue({ id: "exec-1" }),
      update: vi.fn(),
      findUnique: vi.fn(),
    },
  },
}));

vi.mock("../integrations", () => ({
  loadUserIntegrations: vi.fn(),
}));

vi.mock("../capture-form-crm", () => ({
  captureFormToCrm: vi.fn().mockResolvedValue({}),
}));

vi.mock("../anthropic", () => ({
  resolveApiKey: vi.fn(),
}));

describe("Loop Action - runAutomation", () => {
  const mockAutomation = {
    id: "auto-1",
    userId: "user-1",
    active: true,
    triggerJson: JSON.stringify({ type: "webhook" }),
    user: {
      id: "user-1",
      tier: "pro",
      anthropicKey: null,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.automation.findUnique as any).mockResolvedValue(mockAutomation);
    (prisma.execution.count as any).mockResolvedValue(0);
    (loadUserIntegrations as any).mockResolvedValue({});
  });

  it("should iterate over items in a loop", async () => {
    const automationWithLoop = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "loop",
          label: "My Loop",
          params: {
            items: "a, b, c",
            loop_actions: [
              { type: "log", params: { message: "Item: {loop_item}" } }
            ]
          }
        }
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(automationWithLoop);

    const result = await runAutomation("auto-1", {});

    expect(result.status).toBe("success");
    // Steps: [Loop Action, Log A, Log B, Log C]
    expect(result.steps).toHaveLength(4);
    expect(result.steps[0].action).toBe("loop");
    expect(result.steps[1].detail).toBe("Item: a");
    expect(result.steps[2].detail).toBe("Item: b");
    expect(result.steps[3].detail).toBe("Item: c");
  });

  it("should handle nested loops", async () => {
    const automationWithNestedLoop = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "1, 2",
            loop_actions: [
              {
                type: "loop",
                params: {
                  items: "a, b",
                  loop_actions: [
                    { type: "log", params: { message: "{loop_index}:{loop_item}" } }
                  ]
                }
              }
            ]
          }
        }
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(automationWithNestedLoop);

    const result = await runAutomation("auto-1", {});

    expect(result.status).toBe("success");
    // Outer loop, Inner loop 1, Log 1:a, Log 1:b, Inner loop 2, Log 2:a, Log 2:b
    expect(result.steps).toHaveLength(7);
    expect(result.steps[2].detail).toBe("0:a");
    expect(result.steps[3].detail).toBe("1:b");
    expect(result.steps[5].detail).toBe("0:a");
    expect(result.steps[6].detail).toBe("1:b");
  });

  it("should iterate over dynamic items from payload", async () => {
    const automationWithDynamicLoop = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "{my_items}",
            loop_actions: [
              { type: "log", params: { message: "Item: {loop_item}" } }
            ]
          }
        }
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(automationWithDynamicLoop);

    const result = await runAutomation("auto-1", { my_items: ["x", "y"] });

    expect(result.status).toBe("success");
    expect(result.steps).toHaveLength(3);
    expect(result.steps[1].detail).toBe("Item: x");
    expect(result.steps[2].detail).toBe("Item: y");
  });

  it("should pause and resume inside a loop", async () => {
    const automationWithPauseInLoop = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "item1, item2",
            loop_actions: [
              { type: "wait_for_approval", params: { to: "admin@test.com" } },
              { type: "log", params: { message: "Approved: {loop_item}" } }
            ]
          }
        }
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(automationWithPauseInLoop);

    // 1. Run until pause
    const result1 = await runAutomation("auto-1", {});
    expect(result1.status).toBe("waiting");
    // Steps: [Loop, Wait For Approval]
    expect(result1.steps).toHaveLength(2);
    expect(result1.steps[1].status).toBe("paused");

    const pausedPath = (prisma.execution.update as any).mock.calls[0][0].data.pausedPath;
    const resumeToken = (prisma.execution.update as any).mock.calls[0][0].data.resumeToken;

    // 2. Resume
    (prisma.execution.findUnique as any).mockResolvedValue({
      id: "exec-1",
      status: "waiting",
      resumeToken,
      pausedPath,
      inputJson: JSON.stringify({}),
      logJson: JSON.stringify(result1.steps),
      automation: automationWithPauseInLoop,
    });

    const result2 = await resumeAutomation("exec-1", resumeToken);
    expect(result2.status).toBe("waiting"); // Should pause again for the second item
    // Steps: [Loop, Wait For Approval (success), Log 1, Wait For Approval 2 (paused)]
    expect(result2.steps).toHaveLength(4);
    expect(result2.steps[1].status).toBe("success");
    expect(result2.steps[2].detail).toBe("Approved: item1");
    expect(result2.steps[3].status).toBe("paused");

    const pausedPath2 = (prisma.execution.update as any).mock.calls[1][0].data.pausedPath;
    const resumeToken2 = (prisma.execution.update as any).mock.calls[1][0].data.resumeToken;

    // 3. Resume second time
    (prisma.execution.findUnique as any).mockResolvedValue({
      id: "exec-1",
      status: "waiting",
      resumeToken: resumeToken2,
      pausedPath: pausedPath2,
      inputJson: JSON.stringify({}),
      logJson: JSON.stringify(result2.steps),
      automation: automationWithPauseInLoop,
    });

    const result3 = await resumeAutomation("exec-1", resumeToken2);
    expect(result3.status).toBe("success");
    // Steps: [Loop, Wait For Approval 1, Log 1, Wait For Approval 2, Log 2]
    expect(result3.steps).toHaveLength(5);
    expect(result3.steps[4].detail).toBe("Approved: item2");
  });
});
