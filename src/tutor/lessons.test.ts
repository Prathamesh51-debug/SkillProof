import { describe, expect, it } from "vitest";
import { makePayload } from "./model";
import * as lessons from "./lessons";

const router = {
  path: "src/router.ts",
  text: "return 'billing';\n/* second branch */\n😀 return 'billing';",
};
const intake = {
  path: "src/intake.ts",
  text: "export const verified = true;\n",
};
const files = [router, intake];
const billing = { sourcePath: router.path, quote: "return 'billing';" };
const verified = { sourcePath: intake.path, quote: "verified = true" };
const generated = {
  title: "How billing is routed",
  explanation: "The intake records verification. The route returns billing.",
  evidence: [billing, verified],
  unknowns: ["No calling code is included."],
};
const supplied = (file: (typeof files)[number], startUtf16 = 0) => ({
  path: file.path,
  text: file.text.slice(startUtf16),
  startUtf16,
  endUtf16: file.text.length,
});
const request = (...excerpts: ReturnType<typeof supplied>[]) =>
  JSON.stringify({ operation: "lesson", files: excerpts });
const exactRequest = request(supplied(router, 38), supplied(intake));

describe("grounding a generated lesson", () => {
  it("resolves every citation to its original UTF-16 position within the supplied excerpts", () => {
    expect(
      lessons.readLesson(JSON.stringify(generated), files, exactRequest),
    ).toEqual({
      ...generated,
      evidence: [
        { ...billing, startUtf16: 41 },
        { ...verified, startUtf16: 13 },
      ],
    });
  });

  it.each([
    {
      case: "source was selected but its excerpt was omitted",
      evidence: [verified],
      payload: request(supplied(router, 38)),
    },
    {
      case: "two occurrences were supplied in one excerpt",
      evidence: [billing],
      payload: request(supplied(router)),
    },
    {
      case: "two occurrences were supplied in separate excerpts",
      evidence: [billing],
      payload: request(
        { ...supplied(router), text: billing.quote, endUtf16: 17 },
        supplied(router, 38),
      ),
    },
    {
      case: "the cited quote belongs to a different supplied path",
      evidence: [{ ...billing, sourcePath: intake.path }],
      payload: exactRequest,
    },
    {
      case: "a cited quote splits a UTF-16 character",
      evidence: [{ ...billing, quote: "\ude00" }],
      payload: exactRequest,
    },
    {
      case: "a supplied offset doesn't match the selected original",
      evidence: [verified],
      payload: request({
        ...supplied(intake),
        startUtf16: 1,
        endUtf16: intake.text.length + 1,
      }),
    },
    {
      case: "a forged excerpt boundary starts inside a surrogate pair",
      evidence: [{ ...billing, quote: "\ude00" }],
      payload: request(supplied(router, 39)),
    },
  ])("rejects a citation when $case", ({ evidence, payload }) => {
    expect(() =>
      lessons.readLesson(
        JSON.stringify({ ...generated, evidence }),
        files,
        payload,
      ),
    ).toThrow(/source|UTF-16|quote/i);
  });

  it.each([
    { evidence: [] },
    { evidence: [{ ...billing, startUtf16: 41 }] },
    { evidence: [{ ...billing, quote: "" }] },
    { title: "   " },
    { explanation: "x".repeat(4001) },
    { unknowns: ["x".repeat(501)] },
    { unknowns: Array(9).fill("What calls this?") },
    { proficiency: "mastered" },
  ])("rejects invalid lesson fields", (invalidFields) => {
    expect(() =>
      lessons.readLesson(
        JSON.stringify({ ...generated, ...invalidFields }),
        files,
        exactRequest,
      ),
    ).toThrow();
  });

  it("permits an empty unknowns list while limiting the total response size", () => {
    expect(
      lessons.readLesson(
        JSON.stringify({ ...generated, unknowns: [] }),
        files,
        exactRequest,
      ).unknowns,
    ).toEqual([]);
    expect(() =>
      lessons.readLesson(
        JSON.stringify(generated) + " ".repeat(30001),
        files,
        exactRequest,
      ),
    ).toThrow(/large/i);
  });
});

describe("bounded lesson requests", () => {
  it.each([
    ["device", 16000, 2],
    ["cloud", 180000, 8],
  ] as const)(
    "supplies exact %s excerpts and accounts for omissions",
    (mode, limit, fileCount) => {
      const selected = Array.from({ length: 10 }, (_, index) => ({
        path: `src/chapter${index}.ts`,
        text: `export const chapter${index} = '😀';\n`.repeat(300),
      }));
      const direction = "Explain chapter7";
      const payload = makePayload(
        selected,
        {
          goal: "Understand this project",
          difficulty: "beginner",
          count: 2,
          styles: "Explain",
        },
        [],
        "lesson",
        "",
        mode,
        direction,
      );
      const parsed = JSON.parse(payload);
      expect(payload.length).toBeLessThanOrEqual(limit);
      expect(parsed.operation).toBe("lesson");
      expect(parsed.direction).toBe(direction);
      expect(parsed.files).toHaveLength(fileCount);
      expect(parsed.files[0].path).toBe("src/chapter7.ts");
      for (const excerpt of parsed.files) {
        const original = selected.find((file) => file.path === excerpt.path);
        expect(original?.text.slice(excerpt.startUtf16, excerpt.endUtf16)).toBe(
          excerpt.text,
        );
      }
      expect(
        parsed.contextManifest.sources.filter(
          (entry: { ranges: unknown[] }) => entry.ranges.length > 0,
        ),
      ).toHaveLength(fileCount);
      expect(parsed.contextManifest.sources).toHaveLength(10);
    },
  );
});
