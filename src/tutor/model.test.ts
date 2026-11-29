import { describe, expect, it } from "vitest";
import {
  allowedPath,
  validateFiles,
  configSchema,
  readQuestion,
  makePayload,
  readOutline,
} from "./model";

const files = [
  {
    path: "demo/graph.py",
    text: "def route(state):\n    return state['next']\n",
  },
];
describe("project tutor boundaries", () => {
  it("rejects invalid edited outlines before inference instead of truncating them", () => {
    expect(() => readOutline("x".repeat(151))).toThrow(/150/);
    expect(() =>
      readOutline(
        Array.from({ length: 21 }, (_, i) => `Topic ${i}`).join("\n"),
      ),
    ).toThrow(/20/);
    expect(readOutline(" Routing \n\n State ")).toEqual(["Routing", "State"]);
  });
  it("accepts source across languages but excludes credentials and generated trees", () => {
    for (const path of [
      "demo/graph.py",
      "demo/src/app.ts",
      "demo/Main.java",
      "demo/README.md",
    ])
      expect(allowedPath(path)).toBe(true);
    for (const path of [
      "demo/.env",
      "demo/.env.local",
      "demo/node_modules/x.js",
      "demo/.git/config",
      "demo/key.pem",
      "demo/credentials.json",
      "../outside.py",
      "demo/dist/app.js",
    ])
      expect(allowedPath(path)).toBe(false);
  });
  it("rejects oversized, duplicate and binary source snapshots", () => {
    expect(() =>
      validateFiles([{ path: "a.py", text: "x".repeat(40001) }]),
    ).toThrow();
    expect(() => validateFiles([...files, ...files])).toThrow();
    expect(() =>
      validateFiles([{ path: "a.py", text: "bad\u0000text" }]),
    ).toThrow();
    expect(validateFiles(files)).toEqual(files);
  });
  it("supports custom counts and rejects invalid session settings", () => {
    expect(
      configSchema.parse({
        goal: "Explain my LangGraph project",
        count: 45,
        difficulty: "adaptive",
        styles: "prediction, twisted scenarios",
      }).count,
    ).toBe(45);
    expect(() =>
      configSchema.parse({
        goal: "",
        count: 0,
        difficulty: "adaptive",
        styles: "",
      }),
    ).toThrow();
  });
  it("rejects invented source evidence even for hypothetical questions", () => {
    const output = {
      outline: ["Routing"],
      topic: "Routing",
      question: "What changes when next is missing?",
      sourcePath: "demo/graph.py",
      quote: "return state['next']",
      hypothetical: true,
    };
    expect(readQuestion(JSON.stringify(output), files).topic).toBe("Routing");
    expect(() =>
      readQuestion(JSON.stringify({ ...output, quote: "return 42" }), files),
    ).toThrow();
    expect(() =>
      readQuestion(
        JSON.stringify({ ...output, sourcePath: "missing.py" }),
        files,
      ),
    ).toThrow();
  });
  it("explicitly reports source excerpts within the device context limit", () => {
    const config = configSchema.parse({
      goal: "Entire project",
      count: 45,
      difficulty: "adaptive",
      styles: "mixed",
    });
    const payload = makePayload(
      [{ path: "large.py", text: "x".repeat(20000) }],
      config,
      [],
      "question",
      "",
      "device",
    );
    expect(payload.length).toBeLessThanOrEqual(16000);
    expect(JSON.parse(payload).contextManifest.sources[0].chars).toBe(20000);
    expect(makePayload(files, config, [], "question", "", "cloud")).toContain(
      "demo/graph.py",
    );
  });
});
