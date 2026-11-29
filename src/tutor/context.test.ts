import { describe, expect, it } from "vitest";
import {
  contextReport,
  describeContext,
  makePayload,
  locateQuestionSource,
  readQuestion,
  turnSchema,
  type Turn,
} from "./model";

const files = [
  {
    path: "src/router.ts",
    text: "export const route = (next: string) => next;\n",
  },
];
const config = {
  goal: "Understand routing",
  count: 100,
  difficulty: "adaptive" as const,
  styles: "prediction and hypothetical",
};
const question = {
  outline: ["Routing"],
  topic: "Routing",
  question: "What does route return?",
  sourcePath: files[0]!.path,
  quote: "(next: string) => next",
  hypothetical: false,
};
function history(count: number): Turn[] {
  return Array.from({ length: count }, (_, i) => ({
    question: {
      ...question,
      question: `Question ${i}: ${"detail ".repeat(80)}`,
    },
    answer: `Answer ${i} ${"learner reasoning ".repeat(60)}`,
    assessment: {
      feedback: "coaching ".repeat(160),
      assessment: i % 2 ? ("supported" as const) : ("partial" as const),
      followUp: "Trace the next value",
    },
    source: "ON_DEVICE",
  }));
}

describe("bounded project tutoring context", () => {
  it.each([45, 100])(
    "keeps %i turns locally while bounding both AI modes",
    (count) => {
      const turns = history(count);
      const before = JSON.stringify(turns);
      for (const mode of ["device", "cloud"] as const) {
        const payload = makePayload(files, config, turns, "question", "", mode);
        const parsed = JSON.parse(payload);
        expect(payload.length).toBeLessThanOrEqual(
          mode === "device" ? 16000 : 180000,
        );
        expect(parsed.contextManifest.history.total).toBe(count);
        expect(parsed.contextManifest.history.omitted).toBeGreaterThan(0);
        expect(parsed.history.at(-1).question.question).toContain(
          `Question ${count - 1}`,
        );
        expect(parsed.coverage.assessments).toEqual({
          supported: Math.floor(count / 2),
          partial: Math.ceil(count / 2),
          "needs-practice": 0,
          uncertain: 0,
        });
      }
      expect(JSON.stringify(turns)).toBe(before);
    },
  );

  it("retains the full current question, exact source quote and answer for assessment", () => {
    const turns = history(100);
    turns[99] = {
      ...turns[99]!,
      question: {
        ...question,
        question: "Consider missing next. ".repeat(100),
      },
      answer: "",
      assessment: undefined,
    };
    const answer = "Current answer " + "reason ".repeat(400);
    const parsed = JSON.parse(
      makePayload(files, config, turns, "assessment", answer, "device"),
    );
    expect(parsed.history.at(-1).question).toEqual(turns[99]!.question);
    expect(parsed.answer).toBe(answer);
    expect(
      parsed.files.some((file: { text: string }) =>
        file.text.includes(question.quote),
      ),
    ).toBe(true);
  });

  it("includes surrounding conditional branches when assessing a short quoted condition", () => {
    const text =
      "def route(ticket):\n    if not ticket['verified']:\n        return 'verification'\n    if ticket['category'] == 'billing':\n        return 'billing'\n    return 'general'\n";
    const sources = [{ path: "src/router.ts", text }];
    const turns: Turn[] = [
      {
        question: {
          ...question,
          quote: "if ticket['category'] == 'billing':",
          question: "Where does an unverified billing ticket go?",
        },
        answer: "",
        source: "ON_DEVICE",
      },
    ];
    const payload = makePayload(
      sources,
      config,
      turns,
      "assessment",
      "verification",
      "device",
    );
    const parsed = JSON.parse(payload);
    expect(parsed.files[0].text).toBe(text);
    expect(parsed.files[0].startUtf16).toBe(0);
    expect(parsed.files[0].endUtf16).toBe(text.length);
    expect(parsed.contextManifest.sources[0].ranges).toEqual([
      [0, text.length],
    ]);
    expect(parsed.history.at(-1).question).toEqual(turns[0]!.question);
    expect(parsed.answer).toBe("verification");
  });

  it("anchors assessment to the later exact occurrence stored with the question", () => {
    const quote = "return next;";
    const prefix =
      "function first() { return next; }\n" +
      "x".repeat(6000) +
      "\n// later verified branch 😀\n";
    const text = prefix + quote + "\n// later branch ends";
    const q = { ...question, quote };
    const earlier: Turn[] = [0, 1].map((i) => ({
      question: { ...q, question: `Earlier question ${i}` },
      answer: "",
      source: "ON_DEVICE",
    }));
    const request = makePayload(
      [{ path: q.sourcePath, text }],
      config,
      earlier,
      "question",
      "",
      "device",
    );
    expect(locateQuestionSource(q, request)).toBe(prefix.length);
    const turn = {
      question: q,
      answer: "",
      source: "ON_DEVICE" as const,
      sourceStartUtf16: prefix.length,
    };
    const parsed = JSON.parse(
      makePayload(
        [{ path: q.sourcePath, text }],
        config,
        [turn],
        "assessment",
        "next",
        "device",
      ),
    );
    expect(parsed.files[0].startUtf16).toBeGreaterThan(3000);
    expect(parsed.files[0].text).toContain("later verified branch 😀");
    expect(parsed.files[0].text).not.toContain("function first()");
    expect(parsed.history.at(-1).sourceStartUtf16).toBe(prefix.length);
    expect(text.slice(prefix.length, prefix.length + quote.length)).toBe(quote);
  });

  it("requires regeneration for an ambiguous legacy quote instead of choosing its first occurrence", () => {
    const sources = [
      {
        path: question.sourcePath,
        text: question.quote + "\n// different branch\n" + question.quote,
      },
    ];
    expect(() =>
      makePayload(
        sources,
        config,
        [{ question, answer: "", source: "ON_DEVICE" }],
        "assessment",
        "next",
        "device",
      ),
    ).toThrow(/ambiguous|multiple/i);
    expect(() =>
      makePayload(
        sources,
        config,
        [{ question, answer: "", source: "ON_DEVICE" }],
        "assessment",
        "next",
        "device",
      ),
    ).toThrow(/regenerate|new session/i);
  });

  it("accepts valid optional UTF-16 provenance and rejects invalid offsets", () => {
    const base = { question, answer: "", source: "ON_DEVICE" };
    expect(
      turnSchema.parse({ ...base, sourceStartUtf16: 0 }).sourceStartUtf16,
    ).toBe(0);
    for (const sourceStartUtf16 of [-1, 0.5, Number.POSITIVE_INFINITY])
      expect(() => turnSchema.parse({ ...base, sourceStartUtf16 })).toThrow();
    expect(() =>
      makePayload(
        files,
        config,
        [{ ...base, source: "ON_DEVICE", sourceStartUtf16: 0 }],
        "assessment",
        "next",
        "device",
      ),
    ).toThrow(/offset|source/i);
  });

  it("rejects mismatched or malformed request excerpts instead of inventing quote provenance", () => {
    const excerpt = {
      path: question.sourcePath,
      text: question.quote,
      startUtf16: 5000,
      endUtf16: 5000 + question.quote.length,
    };
    expect(() =>
      locateQuestionSource(
        { ...question, sourcePath: "other.ts" },
        JSON.stringify({ files: [excerpt] }),
      ),
    ).toThrow(/request excerpts/i);
    expect(() =>
      locateQuestionSource(
        question,
        JSON.stringify({ files: [{ ...excerpt, startUtf16: -1 }] }),
      ),
    ).toThrow();
    expect(() =>
      locateQuestionSource(
        question,
        JSON.stringify({ files: [{ ...excerpt, endUtf16: 5000 }] }),
      ),
    ).toThrow();
    expect(() =>
      locateQuestionSource(
        { ...question, quote: "\uDE00" },
        JSON.stringify({
          files: [
            {
              path: question.sourcePath,
              text: "😀",
              startUtf16: 0,
              endUtf16: 2,
            },
          ],
        }),
      ),
    ).toThrow(/UTF-16/i);
  });

  it.each([
    {
      text: "return next;\n// other branch\nreturn next;",
      quote: "return next;",
    },
    { text: "aaaa", quote: "aaa" },
  ])(
    "rejects ambiguous quote occurrences within one request excerpt: $text",
    ({ text, quote }) => {
      const payload = JSON.stringify({
        files: [
          {
            path: question.sourcePath,
            text,
            startUtf16: 1000,
            endUtf16: 1000 + text.length,
          },
        ],
      });
      expect(() =>
        locateQuestionSource({ ...question, quote }, payload),
      ).toThrow(/ambiguous|multiple/i);
      expect(() =>
        locateQuestionSource({ ...question, quote }, payload),
      ).toThrow(/regenerate|narrow/i);
    },
  );

  it.each(["device", "cloud"] as const)(
    "keeps expanded %s assessment ranges exact and within their source cap",
    (mode) => {
      const text =
        "😀before ".repeat(600) + question.quote + " after😀".repeat(600);
      const sources = [{ path: question.sourcePath, text }];
      const turns: Turn[] = [{ question, answer: "", source: "ON_DEVICE" }];
      const parsed = JSON.parse(
        makePayload(sources, config, turns, "assessment", "next", mode),
      );
      const excerpt = parsed.files[0];
      expect(excerpt.text.length).toBeGreaterThan(question.quote.length);
      expect(excerpt.text.length).toBeLessThanOrEqual(
        mode === "device" ? 3000 : 6000,
      );
      expect(excerpt.text).toBe(
        text.slice(excerpt.startUtf16, excerpt.endUtf16),
      );
      expect(excerpt.text).toContain(question.quote);
      expect(excerpt.text).not.toMatch(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/u);
      expect(parsed.contextManifest.sources[0].ranges).toEqual([
        [excerpt.startUtf16, excerpt.endUtf16],
      ]);
    },
  );

  it("reduces optional surroundings before refusing mandatory assessment evidence", () => {
    const sources = [
      {
        path: question.sourcePath,
        text: "x".repeat(5000) + question.quote + "y".repeat(5000),
      },
    ];
    const turns: Turn[] = [{ question, answer: "", source: "ON_DEVICE" }];
    const answer = "a".repeat(3000);
    const payload = makePayload(
      sources,
      config,
      turns,
      "assessment",
      answer,
      "device",
      "d".repeat(7000),
    );
    const parsed = JSON.parse(payload);
    expect(payload.length).toBeLessThanOrEqual(16000);
    expect(parsed.files[0].text.length).toBeLessThan(3000);
    expect(parsed.files[0].text).toContain(question.quote);
    expect(parsed.history.at(-1).question).toEqual(question);
    expect(parsed.answer).toBe(answer);
  });

  it("reports omitted files and source ranges and rotates source focus", () => {
    const sources = Array.from({ length: 10 }, (_, i) => ({
      path: `src/part${i}.ts`,
      text: `const part${i} = '😀';\n`.repeat(600),
    }));
    const first = JSON.parse(
      makePayload(sources, config, [], "question", "", "device"),
    );
    expect(first.contextManifest.sources).toHaveLength(10);
    expect(
      first.contextManifest.sources.some(
        (source: { ranges: number[][] }) => source.ranges.length === 0,
      ),
    ).toBe(true);
    const focus = first.files[0];
    expect(
      sources
        .find((file) => file.path === focus.path)!
        .text.slice(focus.startUtf16, focus.endUtf16),
    ).toBe(focus.text);
    const nextTurn: Turn = {
      question: {
        ...question,
        sourcePath: focus.path,
        quote: focus.text.slice(0, 60),
      },
      answer: "",
      source: "ON_DEVICE",
    };
    const next = JSON.parse(
      makePayload(sources, config, [nextTurn], "question", "", "device"),
    );
    expect(next.files[0].path).not.toBe(focus.path);
    expect(next.contextManifest.scope).toMatch(/excerpts/i);
  });

  it("fits 100 selected files and long local history without hiding omissions from the UI", () => {
    const sources = Array.from({ length: 100 }, (_, i) => ({
      path: `src/part${i}.ts`,
      text: "const next = '😀';\n".repeat(60),
    }));
    const turns = history(100).map((turn) => ({
      ...turn,
      answer: "a".repeat(5000),
      assessment: { ...turn.assessment!, feedback: "f".repeat(4000) },
    }));
    const payload = makePayload(
      sources,
      config,
      turns,
      "question",
      "",
      "device",
    );
    const report = contextReport(payload);
    expect(payload.length).toBeLessThanOrEqual(16000);
    expect(report.sources).toHaveLength(100);
    expect(report.history.total).toBe(100);
    expect(report.history.included).toBeGreaterThan(0);
    expect(report.history.omitted).toBe(100 - report.history.included);
    expect(describeContext(payload)).toContain("of 100 selected files");
    expect(describeContext(payload)).toContain(
      `${report.history.omitted} omitted`,
    );
    expect(describeContext(payload)).toContain(
      "Full source and history remain saved locally",
    );
  });

  it("never accepts normalized source quotes as exact original evidence", () => {
    const sources = [{ path: "src/router.ts", text: "const café = '😀';" }];
    const decomposedQuote = "const cafe\u0301 = '😀';";
    expect(() =>
      readQuestion(
        JSON.stringify({ ...question, quote: decomposedQuote }),
        sources,
      ),
    ).toThrow(/quote/i);
    expect(
      readQuestion(
        JSON.stringify({ ...question, quote: "café = '😀'" }),
        sources,
      ).quote,
    ).toBe("café = '😀'");
  });

  it("prioritizes goal and direction relevance among equally covered files", () => {
    const sources = [
      { path: "src/styles.ts", text: "const colors = ['red'];" },
      { path: "src/router.ts", text: "const route = 'home';" },
    ];
    const parsed = JSON.parse(
      makePayload(
        sources,
        config,
        [],
        "question",
        "",
        "device",
        "Focus on router",
      ),
    );
    expect(parsed.files[0].path).toBe("src/router.ts");
  });

  it("rotates within a large file even when earlier questions cite the same short quote", () => {
    const sources = [
      {
        path: "src/router.ts",
        text: "const route = 'start';\n" + "x".repeat(10000),
      },
    ];
    const turns: Turn[] = [0, 1].map((index) => ({
      question: {
        ...question,
        question: `Earlier variation ${index}`,
        quote: "const route",
      },
      answer: "",
      source: "ON_DEVICE",
    }));
    const parsed = JSON.parse(
      makePayload(sources, config, turns, "question", "", "device"),
    );
    expect(parsed.files[0].startUtf16).toBeGreaterThanOrEqual(6000);
  });

  it("rejects an assessment that cannot fit its mandatory current evidence before dispatch", () => {
    const source = [{ path: "source.ts", text: "q".repeat(4000) }];
    const turns: Turn[] = [
      {
        question: {
          ...question,
          outline: Array(20).fill("o".repeat(150)),
          question: "w".repeat(3000),
          sourcePath: "source.ts",
          quote: source[0]!.text,
        },
        answer: "",
        source: "ON_DEVICE",
      },
    ];
    expect(() =>
      makePayload(
        source,
        config,
        turns,
        "assessment",
        "a".repeat(5000),
        "device",
        "d".repeat(2000),
      ),
    ).toThrow(/context|budget/i);
    expect(() =>
      makePayload(files, config, [], "assessment", "answer", "device"),
    ).toThrow(/question/i);
  });

  it("rejects normalized exact repeats without banning new hypothetical variations", () => {
    const turns: Turn[] = [{ question, answer: "", source: "ON_DEVICE" }];
    expect(() =>
      readQuestion(
        JSON.stringify({
          ...question,
          question: "  WHAT   does route return?  ",
        }),
        files,
        turns,
      ),
    ).toThrow(/repeat|previous|duplicate/i);
    expect(
      readQuestion(
        JSON.stringify({
          ...question,
          question: "What would route return if next were empty?",
          hypothetical: true,
        }),
        files,
        turns,
      ).hypothetical,
    ).toBe(true);
  });

  it("accepts old turns and independently records assessment provenance", () => {
    const turn = { question, answer: "next", source: "ON_DEVICE" };
    expect(turnSchema.parse(turn).assessmentSource).toBeUndefined();
    expect(
      turnSchema.parse({ ...turn, assessmentSource: "IN_CLOUD" })
        .assessmentSource,
    ).toBe("IN_CLOUD");
  });
});
