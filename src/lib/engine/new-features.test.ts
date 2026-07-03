
import { describe, it, expect, beforeAll } from "vitest";
import { prisma } from "../db";
import { runAutomation } from "./index";
import { Action } from "../flow-types";

describe("New Features: Looping and Storage", () => {
  let userId: string;

  beforeAll(async () => {
    const user = await prisma.user.upsert({
      where: { email: "test-vitest@example.com" },
      update: {},
      create: {
        email: "test-vitest@example.com",
        passwordHash: "dummy",
      },
    });
    userId = user.id;
  });

  it("should execute a loop and persist storage", async () => {
    const actions: Action[] = [
      {
        type: "storage_set",
        label: "Init Counter",
        params: { key: "vitest_counter", value: "100" },
      },
      {
        type: "loop",
        label: "Loop 3 times",
        params: {
          items: [1, 2, 3],
          actions: [
            {
              type: "storage_get",
              label: "Get Val",
              params: { key: "vitest_counter" },
            },
            {
              type: "log",
              label: "Log Progress",
              params: { message: "Value is {vitest_counter} for item {loop_item}" },
            },
          ],
        },
      },
    ];

    const automation = await prisma.automation.create({
      data: {
        userId,
        name: "Vitest Test Flow",
        active: true,
        triggerJson: JSON.stringify({ type: "webhook" }),
        actionsJson: JSON.stringify(actions),
      },
    });

    const result = await runAutomation(automation.id, {});

    expect(result.status).toBe("success");

    // Check if loop ran 3 times
    // Steps: 1 (storage_set) + 1 (loop start) + 3 iterations * 2 actions (storage_get + log) = 8 steps
    expect(result.steps.length).toBe(8);

    // Check storage in DB
    const storage = await prisma.storage.findUnique({
      where: { userId_key: { userId, key: "vitest_counter" } }
    });
    expect(storage?.value).toBe("100");

    // Verify context substitution in logs
    const lastLog = result.steps[7];
    expect(lastLog.detail).toContain("Value is 100 for item 3");
  });

  it("should handle nested loops correctly without variable shadowing", async () => {
    const actions: Action[] = [
      {
        type: "loop",
        label: "Outer",
        params: {
          items: ["A", "B"],
          actions: [
            {
              type: "loop",
              label: "Inner",
              params: {
                items: [1, 2],
                actions: [
                  { type: "log", label: "InnerLog", params: { message: "Inner {loop_item}" } }
                ]
              }
            },
            {
              type: "log",
              label: "OuterLog",
              params: { message: "Outer {loop_item}" }
            }
          ]
        }
      }
    ];

    const automation = await prisma.automation.create({
      data: {
        userId,
        name: "Nested Loop Test",
        active: true,
        triggerJson: JSON.stringify({ type: "webhook" }),
        actionsJson: JSON.stringify(actions),
      },
    });

    const result = await runAutomation(automation.id, {});
    expect(result.status).toBe("success");

    // Execution structure:
    // 1. Loop Outer starts
    // Iter A:
    //   2. Loop Inner starts
    //   Iter 1: 3. InnerLog "Inner 1"
    //   Iter 2: 4. InnerLog "Inner 2"
    //   5. OuterLog "Outer A"
    // Iter B:
    //   6. Loop Inner starts
    //   Iter 1: 7. InnerLog "Inner 1"
    //   Iter 2: 8. InnerLog "Inner 2"
    //   9. OuterLog "Outer B"

    const outerLogs = result.steps.filter(s => s.label === "OuterLog");
    expect(outerLogs.length).toBe(2);
    expect(outerLogs[0].detail).toBe("Outer A");
    expect(outerLogs[1].detail).toBe("Outer B");
  });
});
