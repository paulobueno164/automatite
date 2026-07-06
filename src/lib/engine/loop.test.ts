import { describe, it, expect, vi, beforeEach } from "vitest";
import { runAction, EngineContext, interpolate, parseLoopItems } from "./actions";
import { runAutomation, resumeAutomation } from "./index";
import { prisma } from "../db";

// Mock do prisma
vi.mock("../db", () => ({
  prisma: {
    automation: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    execution: {
      create: vi.fn(),
      update: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
    },
    lead: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    leadEvent: {
      create: vi.fn(),
    }
  },
}));

// Mock do captureFormToCrm para evitar problemas com DB
vi.mock("../capture-form-crm", () => ({
  captureFormToCrm: vi.fn(),
}));

// Mock do integrations
vi.mock("../integrations", () => ({
  loadUserIntegrations: vi.fn().mockResolvedValue({}),
}));

describe("engine utilities", () => {
  describe("interpolate", () => {
    const ctx = {
      data: {
        user: { name: "Alice", age: 30 },
        items: ["a", "b"],
      },
    } as unknown as EngineContext;

    it("interpolates simple keys", () => {
      expect(interpolate("Hello {user.name}", ctx)).toBe("Hello Alice");
    });

    it("preserves object type if string is exactly one placeholder", () => {
      const result = interpolate("{user}", ctx);
      expect(result).toEqual({ name: "Alice", age: 30 });
    });

    it("preserves array type if string is exactly one placeholder", () => {
      const result = interpolate("{items}", ctx);
      expect(result).toEqual(["a", "b"]);
    });

    it("stringifies placeholders if they are part of a larger string", () => {
      expect(interpolate("Data: {items}", ctx)).toBe("Data: a,b");
    });
  });

  describe("parseLoopItems", () => {
    it("handles JSON arrays", () => {
      expect(parseLoopItems('[1, 2, 3]')).toEqual([1, 2, 3]);
    });

    it("handles comma-separated strings", () => {
      expect(parseLoopItems('apple, banana, orange')).toEqual(['apple', 'banana', 'orange']);
    });

    it("handles single values", () => {
      expect(parseLoopItems('single')).toEqual(['single']);
    });

    it("handles real arrays", () => {
      expect(parseLoopItems([10, 20])).toEqual([10, 20]);
    });
  });
});

describe("loop action execution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("executes a simple loop with log actions", async () => {
    const automation = {
      id: "auto1",
      active: true,
      userId: "user1",
      triggerJson: JSON.stringify({ type: "webhook" }),
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "item1, item2",
            loop_actions: [
              { type: "log", params: { message: "Item: {loop_item} na posição {loop_index}" } }
            ]
          }
        }
      ]),
      user: { tier: "pro", anthropicKey: null }
    };

    (prisma.automation.findUnique as any).mockResolvedValue(automation);
    (prisma.execution.create as any).mockResolvedValue({ id: "exec1" });
    (prisma.execution.count as any).mockResolvedValue(0);

    const result = await runAutomation("auto1", {});

    expect(result.status).toBe("success");
    // 1 (loop start) + 2 (log iterations) = 3 steps
    expect(result.steps).toHaveLength(3);
    expect(result.steps[0].action).toBe("loop");
    expect(result.steps[1].detail).toBe("Item: item1 na posição 0");
    expect(result.steps[2].detail).toBe("Item: item2 na posição 1");
  });

  it("supports nested loops", async () => {
    const automation = {
      id: "auto2",
      active: true,
      userId: "user1",
      triggerJson: JSON.stringify({ type: "webhook" }),
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "A,B",
            loop_actions: [
              {
                type: "loop",
                params: {
                  items: "1,2",
                  loop_actions: [
                    { type: "log", params: { message: "{loop_item_parent}{loop_item}" } } // placeholder manual ou suporte a nested?
                    // No momento nosso interpolate pega loop_item atual.
                    // Para nested precisamos de nomes diferentes ou o engine gerenciar.
                    // Vamos testar se o valor do loop interno sobrescreve e restaura.
                  ]
                }
              }
            ]
          }
        }
      ]),
      user: { tier: "pro", anthropicKey: null }
    };

    // Ajuste do interpolate para suportar algo como {loop_item} vindo do context que é mutado.
    // O engine restaura prevItem, mas no interpolate usamos ctx.data.loop_item.

    (prisma.automation.findUnique as any).mockResolvedValue(automation);
    (prisma.execution.create as any).mockResolvedValue({ id: "exec2" });
    (prisma.execution.count as any).mockResolvedValue(0);

    // Como o interpolate atual só conhece "loop_item", o loop interno vai usar seu próprio loop_item.
    // Se quisermos acessar o pai, precisaríamos de algo como {parent.loop_item} ou o engine injetar com nomes únicos.
    // Mas vamos verificar apenas se o loop interno roda o número correto de vezes.

    const result = await runAutomation("auto2", {});

    // Outer loop: 2 items
    // Inner loop: 2 items per outer item = 4 inner executions
    // Total steps: 1 (outer loop start) + 2 * (1 inner loop start + 2 logs) = 1 + 2 * 3 = 7
    expect(result.steps).toHaveLength(7);
  });

  it("resumes a loop after a pause", async () => {
    const automation = {
      id: "auto3",
      userId: "user1",
      active: true,
      triggerJson: JSON.stringify({ type: "webhook" }),
      actionsJson: JSON.stringify([
        {
          type: "loop",
          params: {
            items: "item1,item2",
            loop_actions: [
              { type: "wait_for_approval", params: { to: "test@test.com" } },
              { type: "log", params: { message: "Continuou {loop_item}" } }
            ]
          }
        },
        { type: "log", params: { message: "Fim" } }
      ]),
      user: { tier: "pro", anthropicKey: null }
    };

    (prisma.automation.findUnique as any).mockResolvedValue(automation);
    (prisma.execution.create as any).mockResolvedValue({ id: "exec3" });
    (prisma.execution.count as any).mockResolvedValue(0);

    // 1. Primeira execução: deve pausar no primeiro item
    const res1 = await runAutomation("auto3", {});
    expect(res1.status).toBe("waiting");
    // Steps: 1 (loop start) + 1 (paused wait_for_approval) = 2
    expect(res1.steps).toHaveLength(2);
    expect(res1.steps[1].status).toBe("paused");

    // Simula o log salvo no banco
    const execution = {
      id: "exec3",
      status: "waiting",
      resumeToken: "token123",
      pausedPath: "0.loop_actions.0.0", // Action 0 (loop), loop_actions, item 0, sub-action 0 (wait)
      inputJson: JSON.stringify({}),
      logJson: JSON.stringify(res1.steps),
      automation: automation
    };

    (prisma.execution.findUnique as any).mockResolvedValue(execution);

    // 2. Resume
    const res2 = await resumeAutomation("exec3", "token123");
    expect(res2.status).toBe("waiting"); // Deve pausar novamente no SEGUNDO item

    // Steps: loop(ok), wait(success), log(success), wait(paused)
    // Na retomada, o runActionSequence retoma o loop a partir do itemIndex 0.
    // O item 0 roda a sub-action 1 (log) e termina.
    // O loop avança para item 1.
    // O item 1 roda sub-action 0 (wait) e pausa.

    expect(res2.steps).toHaveLength(4);
    expect(res2.steps[2].detail).toBe("Continuou item1");
    expect(res2.steps[3].status).toBe("paused");

    // 3. Segundo Resume
    const execution2 = {
      ...execution,
      pausedPath: "0.loop_actions.1.0",
      logJson: JSON.stringify(res2.steps)
    };
    (prisma.execution.findUnique as any).mockResolvedValue(execution2);

    const res3 = await resumeAutomation("exec3", "token123");
    expect(res3.status).toBe("success");
    // Steps: ...prev, wait(success), log(success), Fim(success)
    expect(res3.steps).toHaveLength(6);
    expect(res3.steps[4].detail).toBe("Continuou item2");
    expect(res3.steps[5].detail).toBe("Fim");
  });
});
