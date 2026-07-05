import { runAction, EngineContext } from "./actions";
import { Action } from "../flow-types";
import { describe, it, expect, vi } from "vitest";

vi.mock("@anthropic-ai/sdk", () => {
  const Anthropic = vi.fn();
  Anthropic.prototype.messages = {
    create: vi.fn().mockResolvedValue({
      content: [{ type: "text", text: "suporte" }],
    }),
  };
  return { default: Anthropic };
});

describe("ai_classify action", () => {
  it("should classify text correctly", async () => {
    const action: Action = {
      type: "ai_classify",
      params: {
        text: "Meu boleto não chegou",
        categories: "vendas, suporte, financeiro",
      },
    };

    const ctx: EngineContext = {
      data: {},
      userId: "user_123",
      automationId: "auto_123",
      executionId: "exec_123",
      apiKey: "fake_key",
      getIntegrations: async () => ({}),
    };

    const step = await runAction(action, ctx);

    if (step.status === "error") {
      console.log("Error detail:", step.detail);
    }

    expect(step.status).toBe("success");
    expect(step.detail).toContain("suporte");
    expect(ctx.data.ai_classification).toBe("suporte");
  });

  it("should fail if text is missing", async () => {
    const action: Action = {
      type: "ai_classify",
      params: {
        categories: "a, b, c",
      },
    };

    const ctx: EngineContext = {
      data: {},
      userId: "u",
      automationId: "a",
      executionId: "e",
      apiKey: "k",
      getIntegrations: async () => ({}),
    };

    const step = await runAction(action, ctx);
    expect(step.status).toBe("error");
    expect(step.detail).toContain("Texto para classificar ausente");
  });
});
