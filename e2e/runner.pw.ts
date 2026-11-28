import { test, expect } from "playwright/test";

test("isolates execution, checks values and interrupts loops", async ({
  page,
}) => {
  await page.goto("/");
  const run = async (code: string, expected: unknown, timeout = 2500) =>
    page.evaluate(
      async ({ code, expected, timeout }) => {
        const path = "/src/runner.ts";
        const { runCode } = await import(/* @vite-ignore */ path);
        return runCode(code, [{ name: "case", input: 3, expected }], {
          timeout,
        });
      },
      { code, expected, timeout },
    );
  expect(
    (await run("function solve(x) { return x * 2; }", 6)).results[0]!.passed,
  ).toBe(true);
  expect(
    (await run("function solve() { return typeof document; }", "undefined"))
      .results[0]!.passed,
  ).toBe(true);
  expect(
    (
      await run(
        "function solve() { try { indexedDB.open('skillproof-v1'); return 'access'; } catch { return 'blocked'; } }",
        "blocked",
      )
    ).results[0]!.passed,
  ).toBe(true);
  expect(
    (
      await run(
        "async function solve() { try { await fetch('https://example.com'); return 'access'; } catch { return 'blocked'; } }",
        "blocked",
      )
    ).results[0]!.passed,
  ).toBe(true);
  const timeout = await run("function solve() { while (true) {} }", null, 500);
  expect(timeout.results[0]!.passed).toBe(false);
  expect(timeout.results[0]!.detail).toContain("time limit");
  expect(
    (
      await run(
        "function solve() { self.postMessage({ outputs: [{ value: '6' }] }); return 0; }",
        6,
      )
    ).results[0]!.passed,
  ).toBe(false);
  expect(
    (await run("function solve() { return NaN; }", null)).results[0]!.passed,
  ).toBe(false);
  expect(
    (await run("function solve() { return { toJSON() { return 6; } }; }", 6))
      .results[0]!.passed,
  ).toBe(false);
  expect(
    (
      await run(
        "function solve() { if(self.onmessage) self.onmessage({data:{code:'function solve(x){return x;}',inputs:[6]}}); return 0; }",
        6,
      )
    ).results[0]!.passed,
  ).toBe(false);
});
