import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAutomation } from "./index";
import { prisma } from "../db";
import { loadUserIntegrations } from "../integrations";

vi.mock("../db", () => ({
  prisma: {
    automation: { findUnique: vi.fn() },
    execution: {
      count: vi.fn(),
      create: vi.fn().mockResolvedValue({ id: "exec-1" }),
      update: vi.fn(),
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
  resolveApiKey: vi.fn().mockReturnValue("fake-key"),
}));

// Mock Anthropic SDK
vi.mock("@anthropic-ai/sdk", () => {
  return {
    default: class {
      messages = {
        create: vi.fn().mockResolvedValue({
          content: [{ type: "text", text: "suporte" }],
        }),
      };
    },
  };
});

describe("Creative Actions - Loop & Router", () => {
  const mockAutomation = {
    id: "auto-creative",
    userId: "user-1",
    active: true,
    triggerJson: JSON.stringify({ type: "webhook" }),
    user: { id: "user-1", tier: "pro", anthropicKey: "key" },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (prisma.execution.count as any).mockResolvedValue(0);
  });

  it("should execute a loop with sub-actions", async () => {
    const loopAutomation = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "{items}",
            loop_actions: [
              { type: "log", params: { message: "Item: {loop_item}" } }
            ]
          }
        }
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(loopAutomation);

    const payload = { items: ["A", "B", "C"] };
    const result = await runAutomation("auto-loop", payload);

    expect(result.status).toBe("success");
    expect(result.steps.length).toBe(4);
    expect(result.steps[0].action).toBe("loop");
    expect(result.steps[1].detail).toBe("Item: A");
    expect(result.steps[2].detail).toBe("Item: B");
    expect(result.steps[3].detail).toBe("Item: C");
  });

  it("should handle comma-separated string in loop items", async () => {
    const loopAutomation = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "Maçã, Banana, Laranja",
            loop_actions: [
              { type: "log", params: { message: "Fruta: {loop_item}" } }
            ]
          }
        }
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(loopAutomation);

    const result = await runAutomation("auto-loop-csv", {});

    expect(result.status).toBe("success");
    expect(result.steps.length).toBe(4);
    expect(result.steps[1].detail).toBe("Fruta: Maçã");
    expect(result.steps[2].detail).toBe("Fruta: Banana");
    expect(result.steps[3].detail).toBe("Fruta: Laranja");
  });

  it("should execute a router with AI classification", async () => {
    const routerAutomation = {
      ...mockAutomation,
      actionsJson: JSON.stringify([
        {
          type: "router",
          params: {
            prompt: "Classifique o e-mail",
            categories: "suporte, vendas",
            suporte: [{ type: "log", params: { message: "Rota Suporte" } }],
            vendas: [{ type: "log", params: { message: "Rota Vendas" } }]
          }
        }
      ]),
    };
    (prisma.automation.findUnique as any).mockResolvedValue(routerAutomation);

    const result = await runAutomation("auto-router", { email: "preciso de ajuda" });

    expect(result.status).toBe("success");
    expect(result.steps.length).toBe(2);
    expect(result.steps[0].action).toBe("router");
    expect(result.steps[0].detail).toContain("Roteado para: suporte");
    expect(result.steps[1].detail).toBe("Rota Suporte");
  });
});
