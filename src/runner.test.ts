import { describe, it, expect } from "vitest";
import { checkOutputs } from "./runner";

describe("untrusted runner result validation", () => {
  const cases = [
    { name: "object", input: {}, expected: { a: 1, b: 2 } },
    { name: "null", input: {}, expected: null },
  ];
  it("checks returned values against authored expectations regardless of key order", () => {
    expect(
      checkOutputs([{ value: '{"b":2,"a":1}' }, { value: "null" }], cases).map(
        (r) => r.passed,
      ),
    ).toEqual([true, true]);
  });
  it("rejects incomplete and oversized messages", () => {
    expect(() => checkOutputs([{ value: "null" }], cases)).toThrow();
    expect(() =>
      checkOutputs([{ value: "x".repeat(5001) }, { value: "null" }], cases),
    ).toThrow();
  });
  it("does not trust a learner's passed flag or malformed JSON", () => {
    expect(() =>
      checkOutputs([{ passed: true }, { value: "null" }], cases),
    ).toThrow();
    expect(
      checkOutputs(
        [{ value: "bad" }, { error: "ReferenceError" }],
        cases,
      ).every((r) => !r.passed),
    ).toBe(true);
  });
});
