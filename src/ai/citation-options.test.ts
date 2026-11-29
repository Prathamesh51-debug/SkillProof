import { describe, it, expect } from "vitest";
import { citationOptions, lessonCitationOptions } from "./citation-options";
describe("constrained device citations", () => {
  it("prefers unique code lines over comments and ambiguous repeated statements", () => {
    const result = citationOptions([
      {
        path: "a.py",
        text: '# routing example\ndef first(state):\n    return "billing"\ndef later(state):\n    return "billing"\n',
      },
    ]);
    expect(result.quotes).not.toContain("# routing example");
    expect(result.quotes).not.toContain('return "billing"');
    expect(result.quotes).toContain("def later(state):");
  });
  it("offers only short exact quotes from the primary selected excerpt", () => {
    const text =
      'def route(state):\n    if state.get("verified"):\n        return "approve"\n';
    const result = citationOptions([
      { path: "graph.py", text },
      { path: "other.py", text: "unrelated = 3" },
    ]);
    expect(result.path).toBe("graph.py");
    expect(result.quotes.length).toBeGreaterThan(0);
    for (const quote of result.quotes) expect(text.includes(quote)).toBe(true);
    expect(result.quotes.includes("unrelated = 3")).toBe(false);
  });
  it("bounds enum size and retains a valid fallback for long source lines", () => {
    expect(
      citationOptions([{ path: "a.py", text: "x".repeat(10000) }]).quotes[0]!
        .length,
    ).toBeLessThanOrEqual(160);
    expect(
      citationOptions([
        {
          path: "a.py",
          text: Array.from(
            { length: 100 },
            (_, i) => `statement_${i} = value_${i}`,
          ).join("\n"),
        },
      ]).quotes.length,
    ).toBeLessThanOrEqual(24);
  });
  it("offers a unique whole-excerpt lesson citation when the short fallback repeats", () => {
    const repeatedSource = "x".repeat(3000);
    expect(
      lessonCitationOptions([
        { path: "a.ts", text: repeatedSource },
        { path: "b.ts", text: "export const route = 'billing';\n" },
      ]),
    ).toEqual([
      { path: "a.ts", quotes: [repeatedSource] },
      { path: "b.ts", quotes: ["export const route = 'billing';"] },
    ]);
  });
  it("refuses missing source instead of inventing a citation", () => {
    expect(() => citationOptions([])).toThrow();
  });
});
