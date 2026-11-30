import { describe, it, expect } from "vitest";
import { parseModelJson } from "./model-json";
describe("model JSON control characters", () => {
  it("rejects an ambiguous backslash followed by a literal control character", () => {
    expect(() => parseModelJson('{"x":"a' + "\\" + "\n" + 'a"}')).toThrow();
  });
  it("preserves source newlines when a device model forgets JSON string escaping", () => {
    expect(parseModelJson('{"quote":"return (\n    value\n)"}')).toEqual({
      quote: "return (\n    value\n)",
    });
  });
  it("preserves literal tabs and valid escaped quotes and backslashes", () => {
    expect(parseModelJson('{"quote":"a\tb"}')).toEqual({ quote: "a\tb" });
    const value = { quote: 'path \\ and "quoted"\ncode' };
    expect(parseModelJson(JSON.stringify(value))).toEqual(value);
  });
  it("still rejects missing delimiters and executable or fenced output", () => {
    for (const input of [
      '{"quote":"unfinished',
      "```json\n{}\n```",
      '({quote:eval("bad")})',
    ])
      expect(() => parseModelJson(input)).toThrow();
  });
});

it("does not disclose model text when malformed JSON is rejected", () => {
  const marker = "PRIVATE";
  let failure: unknown;
  try {
    parseModelJson(marker);
  } catch (error) {
    failure = error;
  }
  expect(failure).toBeInstanceOf(Error);
  expect((failure as Error).message).toBe(
    "The AI response was not valid JSON. Try again.",
  );
  expect((failure as Error).message).not.toContain(marker);
});
