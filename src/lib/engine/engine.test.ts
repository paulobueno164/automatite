import { describe, it, expect } from "vitest";
import { interpolate, parseLoopItems, EngineContext } from "./actions";

describe("Engine Actions Utilities", () => {
  const mockCtx: EngineContext = {
    data: {
      name: "Alice",
      user: { id: 123, email: "alice@example.com" },
      items: [1, 2, 3],
      empty: null,
    },
    userId: "u1",
    automationId: "a1",
    executionId: "e1",
    getIntegrations: async () => ({}),
  };

  describe("interpolate", () => {
    it("should replace simple placeholders", () => {
      expect(interpolate("Hello {name}", mockCtx)).toBe("Hello Alice");
    });

    it("should replace nested placeholders", () => {
      expect(interpolate("ID: {user.id}", mockCtx)).toBe("ID: 123");
      expect(interpolate("Email: {user.email}", mockCtx)).toBe("Email: alice@example.com");
    });

    it("should preserve type for single placeholder", () => {
      expect(interpolate("{items}", mockCtx)).toEqual([1, 2, 3]);
    });

    it("should return placeholder if key not found", () => {
      expect(interpolate("Missing {notfound}", mockCtx)).toBe("Missing {notfound}");
    });

    it("should handle mixed content with stringification", () => {
      expect(interpolate("Items are {items}", mockCtx)).toBe("Items are 1,2,3");
    });

    it("should recurse into arrays and objects", () => {
      const input = {
        msg: "Hi {name}",
        list: ["{user.id}", "raw"],
        nested: { key: "{user.email}" }
      };
      const expected = {
        msg: "Hi Alice",
        list: [123, "raw"],
        nested: { key: "alice@example.com" }
      };
      expect(interpolate(input, mockCtx)).toEqual(expected);
    });
  });

  describe("parseLoopItems", () => {
    it("should return array as is", () => {
      expect(parseLoopItems([1, 2])).toEqual([1, 2]);
    });

    it("should parse JSON array", () => {
      expect(parseLoopItems("[1, 2, 3]")).toEqual([1, 2, 3]);
    });

    it("should parse JSON object as single item array", () => {
      expect(parseLoopItems('{"a": 1}')).toEqual([{ a: 1 }]);
    });

    it("should split CSV string", () => {
      expect(parseLoopItems("a, b, c")).toEqual(["a", "b", "c"]);
    });

    it("should return single string as single item array", () => {
      expect(parseLoopItems("hello")).toEqual(["hello"]);
    });

    it("should handle empty string", () => {
      expect(parseLoopItems("")).toEqual([]);
    });

    it("should handle placeholder via interpolation (manual simulation)", () => {
      // In the engine, we interpolate BEFORE parseLoopItems
      const items = parseLoopItems(interpolate("{items}", mockCtx));
      expect(items).toEqual([1, 2, 3]);
    });
  });
});
