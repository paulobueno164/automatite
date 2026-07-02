import { describe, it, expect } from "vitest";
import { Action, ExecutionStep } from "../flow-types";
import { EngineContext } from "./actions";
import { runActionSequence } from "./index";

describe("Loop Action", () => {
  it("should execute basic loop with interpolation", async () => {
    const ctx: EngineContext = {
      data: { my_list: ["a", "b", "c"] },
      userId: "u1",
      automationId: "a1",
      executionId: "e1",
      getIntegrations: async () => ({}),
    };

    const actions: Action[] = [
      {
        type: "loop",
        params: {
          items: "{my_list}",
          actions: [
            { type: "log", params: { message: "Item: {loop_item} Index: {loop_index}" } }
          ]
        }
      }
    ];

    const steps: ExecutionStep[] = [];
    const result = await runActionSequence(actions, ctx, steps);

    expect(result.paused).toBe(false);
    expect(steps.length).toBe(4); // 1 loop start + 3 logs
    expect(steps[1].detail).toBe("Item: a Index: 0");
    expect(steps[2].detail).toBe("Item: b Index: 1");
    expect(steps[3].detail).toBe("Item: c Index: 2");
  });

  it("should handle nested loops and restore variable scoping", async () => {
    const ctx: EngineContext = {
      data: {},
      userId: "u1",
      automationId: "a1",
      executionId: "e1",
      getIntegrations: async () => ({}),
    };

    const nestedActions: Action[] = [
      {
        type: "loop",
        params: {
          items: "Outer1,Outer2",
          actions: [
            {
              type: "loop",
              params: {
                items: "InnerX,InnerY",
                actions: [
                  { type: "log", params: { message: "{loop_item} of {loop_index}" } }
                ]
              }
            },
            { type: "log", params: { message: "Back to {loop_item}" } }
          ]
        }
      }
    ];

    const steps: ExecutionStep[] = [];
    await runActionSequence(nestedActions, ctx, steps);

    // Structure:
    // 0: Loop Outer
    //   Iteration 0 (Outer1):
    //     1: Loop Inner
    //       2: Log (InnerX of 0)
    //       3: Log (InnerY of 1)
    //     4: Log (Back to Outer1)
    //   Iteration 1 (Outer2):
    //     5: Loop Inner
    //       6: Log (InnerX of 0)
    //       7: Log (InnerY of 1)
    //     8: Log (Back to Outer2)

    expect(steps.length).toBe(9);
    expect(steps[4].detail).toBe("Back to Outer1");
    expect(steps[8].detail).toBe("Back to Outer2");
  });

  it("should support pausing and resuming within loop", async () => {
    const ctx: EngineContext = {
      data: {},
      userId: "u1",
      automationId: "a1",
      executionId: "e1",
      getIntegrations: async () => ({}),
    };

    const pausedActions: Action[] = [
      {
        type: "loop",
        params: {
          items: "1,2",
          actions: [
            { type: "log", params: { message: "Before {loop_item}" } },
            { type: "wait_for_approval", params: { to: "admin" } },
            { type: "log", params: { message: "After {loop_item}" } }
          ]
        }
      }
    ];

    const pausedSteps: ExecutionStep[] = [];
    const pausedResult = await runActionSequence(pausedActions, ctx, pausedSteps);

    expect(pausedResult.paused).toBe(true);
    expect(pausedResult.pausedPath).toBe("0.0.1");

    // Resume
    pausedSteps[pausedSteps.length - 1].status = "success";
    const resumeResult = await runActionSequence(pausedActions, ctx, pausedSteps, {
      resumePath: pausedResult.pausedPath
    });

    expect(resumeResult.paused).toBe(true);
    expect(resumeResult.pausedPath).toBe("0.1.1");

    // Resume again
    pausedSteps[pausedSteps.length - 1].status = "success";
    const finalResult = await runActionSequence(pausedActions, ctx, pausedSteps, {
        resumePath: resumeResult.pausedPath
    });
    expect(finalResult.paused).toBe(false);
    expect(pausedSteps.length).toBe(7);
  });
});
