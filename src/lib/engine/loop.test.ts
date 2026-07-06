
import { describe, it, expect, vi } from "vitest";
import { runAutomation, resumeAutomation } from "./index";
import { prisma } from "../db";

// Mock do Anthropic e outras integrações não necessárias aqui
vi.mock("../anthropic", () => ({ resolveApiKey: () => "mock-key" }));
vi.mock("../capture-form-crm", () => ({ captureFormToCrm: async () => null }));
vi.mock("../integrations", () => ({ loadUserIntegrations: () => ({}) }));
vi.mock("../tiers", () => ({
  getTier: () => ({ name: "Free", maxExecutionsPerMonth: 100 }),
  startOfMonth: () => new Date(2000, 0, 1)
}));

describe("Flow Engine - Loops and Resumption", () => {
  it("should execute a simple loop", async () => {
    // Mock do prisma.automation.findUnique
    const mockAutomation = {
      id: "aut-1",
      active: true,
      userId: "user-1",
      triggerJson: JSON.stringify({ type: "webhook" }),
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "A, B, C",
            loop_actions: [
              { type: "log", params: { message: "Item: {loop_item}" } }
            ]
          }
        }
      ]),
      user: { id: "user-1", tier: "free", anthropicKey: null }
    };

    vi.spyOn(prisma.automation, "findUnique").mockResolvedValue(mockAutomation as any);
    vi.spyOn(prisma.execution, "create").mockResolvedValue({ id: "exec-1" } as any);
    vi.spyOn(prisma.execution, "update").mockResolvedValue({} as any);
    vi.spyOn(prisma.execution, "count").mockResolvedValue(0);

    const result = await runAutomation("aut-1", {});

    expect(result.status).toBe("success");
    expect(result.steps).toHaveLength(4); // 1 loop start + 3 logs
    expect(result.steps[1].detail).toBe("Item: A");
    expect(result.steps[2].detail).toBe("Item: B");
    expect(result.steps[3].detail).toBe("Item: C");
  });

  it("should loop over a dynamic variable", async () => {
    const mockAutomation = {
      id: "aut-dynamic",
      active: true,
      userId: "user-1",
      triggerJson: JSON.stringify({ type: "webhook" }),
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "{my_list}",
            loop_actions: [
              { type: "log", params: { message: "Item: {loop_item}" } }
            ]
          }
        }
      ]),
      user: { id: "user-1", tier: "free", anthropicKey: null }
    };

    vi.spyOn(prisma.automation, "findUnique").mockResolvedValue(mockAutomation as any);
    vi.spyOn(prisma.execution, "create").mockResolvedValue({ id: "exec-dyn" } as any);
    vi.spyOn(prisma.execution, "update").mockResolvedValue({} as any);

    const result = await runAutomation("aut-dynamic", { my_list: ["X", "Y"] });

    expect(result.status).toBe("success");
    expect(result.steps).toHaveLength(3); // 1 loop start + 2 logs
    expect(result.steps[1].detail).toBe("Item: X");
    expect(result.steps[2].detail).toBe("Item: Y");
  });

  it("should pause and resume inside a loop", async () => {
    const mockAutomation = {
      id: "aut-2",
      active: true,
      userId: "user-1",
      triggerJson: JSON.stringify({ type: "webhook" }),
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "A, B",
            loop_actions: [
              { type: "wait_for_approval", params: { to: "admin@test.com" } },
              { type: "log", params: { message: "Approved: {loop_item}" } }
            ]
          }
        }
      ]),
      user: { id: "user-1", tier: "free", anthropicKey: null }
    };

    vi.spyOn(prisma.automation, "findUnique").mockResolvedValue(mockAutomation as any);
    vi.spyOn(prisma.execution, "create").mockResolvedValue({ id: "exec-2" } as any);

    // Primeiro disparo
    const result1 = await runAutomation("aut-2", {});
    expect(result1.status).toBe("waiting");
    expect(result1.steps).toHaveLength(2); // Loop start + Approval 1

    // Mock para resume
    const mockExecution = {
      id: "exec-2",
      status: "waiting",
      resumeToken: "token-123",
      pausedPath: "0.loop_actions.0.0",
      inputJson: JSON.stringify({}),
      logJson: JSON.stringify(result1.steps),
      automation: mockAutomation
    };

    vi.spyOn(prisma.execution, "findUnique").mockResolvedValue(mockExecution as any);

    // Retomada 1 (Aprova item A)
    const result2 = await resumeAutomation("exec-2", "token-123");
    expect(result2.status).toBe("waiting"); // Pausa de novo no item B
    expect(result2.steps).toHaveLength(4); // Loop + Appr A + Log A + Appr B
    expect(result2.steps[2].detail).toBe("Approved: A");

    // Retomada 2 (Aprova item B)
    const mockExecution2 = {
        ...mockExecution,
        pausedPath: "0.loop_actions.1.0",
        logJson: JSON.stringify(result2.steps)
    };
    vi.spyOn(prisma.execution, "findUnique").mockResolvedValue(mockExecution2 as any);

    const result3 = await resumeAutomation("exec-2", "token-123");
    expect(result3.status).toBe("success");
    expect(result3.steps).toHaveLength(5); // Loop + Appr A + Log A + Appr B + Log B
    expect(result3.steps[4].detail).toBe("Approved: B");
  });
});
