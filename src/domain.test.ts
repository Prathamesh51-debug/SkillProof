import { describe, it, expect } from "vitest";
import { projects } from "./curriculum";
import {
  newSession,
  editCode,
  saveExplanation,
  savePrediction,
  saveRun,
  advance,
  recordHelp,
  retentionDue,
  readBackup,
} from "./domain";

const passed = (taskId: string, revision: number) => ({
  revision,
  taskId,
  elapsedMs: 2,
  results: projects
    .flatMap((p) => p.tasks)
    .find((t) => t.id === taskId)!
    .cases.map((c) => ({ name: c.name, passed: true })),
});

describe("revision-bound learning", () => {
  it("invalidates passing results when code changes", () => {
    let s = newSession("cart", 100);
    s = saveRun(s, passed("cart-practice", s.revision), 200);
    expect(s.runs).toHaveLength(1);
    s = editCode(s, "function solve(input) { return 0; }");
    expect(() => advance(s, 300)).toThrow(/pass/i);
    expect(() =>
      saveRun(
        s,
        {
          revision: s.revision - 1,
          taskId: "cart-practice",
          results: [],
          elapsedMs: 1,
        },
        300,
      ),
    ).toThrow(/changed/i);
  });
  it("requires explanation and correct prediction before transfer", () => {
    let s = newSession("cart", 100);
    s = saveRun(s, passed("cart-practice", s.revision), 200);
    expect(() => advance(s, 300)).toThrow(/explain/i);
    s = saveExplanation(
      s,
      "The original code adds each price but forgets quantity, so totals are incorrect.",
    );
    expect(() => advance(s, 300)).toThrow(/prediction/i);
    s = savePrediction(s, projects[0]!.prediction.answer);
    s = advance(s, 300);
    expect(s.stage).toBe("transfer");
    expect(s.runs).toHaveLength(1);
    expect(() => recordHelp(s, "device")).toThrow(/independent/i);
  });
  it("does not label early practice as delayed retention", () => {
    let s = newSession("cart", 100);
    s = saveExplanation(
      s,
      "The original code adds each price but forgets quantity, so totals are incorrect.",
    );
    s = savePrediction(s, projects[0]!.prediction.answer);
    s = saveRun(s, passed("cart-practice", s.revision), 200);
    s = advance(s, 300);
    s = saveRun(s, passed("cart-transfer", s.revision), 400);
    s = advance(s, 500);
    expect(s.stage).toBe("waiting");
    expect(retentionDue(s)).toBe(400 + 24 * 60 * 60 * 1000);
    expect(() => advance(s, 1000)).toThrow(/24 hours/i);
    expect(advance(s, retentionDue(s)!).stage).toBe("retention");
  });
  it("refuses malformed and oversized backups", () => {
    expect(() =>
      readBackup('{"version":1,"sessions":[{"id":"bad"}]}'),
    ).toThrow();
    expect(() => readBackup("x".repeat(32_000_001))).toThrow(/large/i);
  });
  it("can restore its own bounded history even when attempts exceed two megabytes", () => {
    let s = editCode(
      newSession("cart"),
      " ".repeat(11_000) + "function solve() { return 0; }",
    );
    for (let i = 0; i < 200; i++)
      s = saveRun(s, passed("cart-practice", s.revision));
    const backup = JSON.stringify({ version: 1, sessions: [s] });
    expect(backup.length).toBeGreaterThan(2_000_000);
    expect(readBackup(backup)[0]!.runs).toHaveLength(200);
  });
  it("rejects invented completion, invalid dates and mismatched authored cases", () => {
    const fresh = newSession("cart");
    expect(() =>
      readBackup(
        JSON.stringify({
          version: 1,
          sessions: [{ ...fresh, stage: "complete", transferPassedAt: 0 }],
        }),
      ),
    ).toThrow();
    expect(() =>
      readBackup(
        JSON.stringify({
          version: 1,
          sessions: [{ ...fresh, startedAt: 9e20 }],
        }),
      ),
    ).toThrow();
    const s = saveRun(fresh, passed("cart-practice", fresh.revision));
    s.runs[0]!.results[0]!.name = "not an authored case";
    expect(() =>
      readBackup(JSON.stringify({ version: 1, sessions: [s] })),
    ).toThrow();
  });
  it("retains incorrect predictions after a corrected answer", () => {
    let s = savePrediction(newSession("cart"), "1500");
    s = savePrediction(s, "500");
    expect(s.predictions.map((p) => p.correct)).toEqual([false, true]);
  });
});

describe("checked curriculum", () => {
  it("has three unique projects with three distinct tasks and substantive cases", () => {
    expect(projects).toHaveLength(3);
    const ids = projects.flatMap((p) => p.tasks.map((t) => t.id));
    expect(new Set(ids).size).toBe(9);
    for (const p of projects)
      for (const t of p.tasks) expect(t.cases.length).toBeGreaterThanOrEqual(5);
  });
  it("reference implementations pass every authored case", () => {
    for (const p of projects)
      for (const t of p.tasks) {
        // Only trusted authored reference implementations run in this Node test.
        const solve = new Function(`${t.reference}\nreturn solve;`)() as (
          input: unknown,
        ) => unknown;
        for (const c of t.cases)
          expect(solve(structuredClone(c.input)), `${t.id}: ${c.name}`).toEqual(
            c.expected,
          );
      }
  });
});
