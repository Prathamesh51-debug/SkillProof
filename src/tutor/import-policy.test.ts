import { describe, expect, it } from "vitest";
import { exclusionReason, scanFiles, recommendFiles } from "./import-policy";
describe("large project metadata scan", () => {
  it("skips empty package markers before source selection and text reads", () => {
    const result = scanFiles([
      {
        name: "__init__.py",
        webkitRelativePath: "repo/src/__init__.py",
        size: 0,
      },
      { name: "routes.py", webkitRelativePath: "repo/src/routes.py", size: 40 },
    ]);
    expect(result.candidates.map((file) => file.name)).toEqual(["routes.py"]);
    expect(result.excluded).toMatchObject({ empty: 1 });
  });
  it("excludes embedded credential names without rejecting tokenizer source", () => {
    for (const path of [
      "app/firebase-service-account.json",
      "app/config/prod.credentials.json",
      "app/tokens/access.json",
      "app/private-key/key.json",
    ])
      expect(exclusionReason(path)).toBe("private");
    expect(exclusionReason("app/src/tokenizer.py")).toBeUndefined();
  });
  it("does not recommend ASCII files that exceed the per-file character budget", () => {
    expect(
      recommendFiles([
        { name: "a.py", size: 50000 },
        { name: "b.py", size: 50000 },
        { name: "c.py", size: 1000 },
      ]).map((f) => f.name),
    ).toEqual(["c.py"]);
  });
  it("excludes dependency variants, environments, bundles, lockfiles and secrets before reading", () => {
    for (const path of [
      "app/node_modules/lib/a.ts",
      "app/.node_modules/lib/a.js",
      "app/Lib/site-packages/pkg/a.py",
      "app/.venv/lib/a.py",
      "app/.next/static/app.js",
      "app/package-lock.json",
      "app/pnpm-lock.yaml",
      "app/src/app.min.js",
      "app/.env.production",
      "app/service-account.json",
      "app/config/credentials.json",
    ]) {
      expect(exclusionReason(path)).not.toBeUndefined();
    }
    expect(exclusionReason("app/packages/agent/src/graph.py")).toBeUndefined();
    expect(exclusionReason("app/src/tokenizer.py")).toBeUndefined();
  });
  it("handles a 13,299-file folder using metadata alone", () => {
    const files = [
      ...Array.from({ length: 13200 }, (_, i) => ({
        name: `dep${i}.js`,
        webkitRelativePath: `project/node_modules/pkg${i}/main.js`,
        size: 250,
      })),
      ...Array.from({ length: 99 }, (_, i) => ({
        name: `module${i}.py`,
        webkitRelativePath: `project/src/module${i}.py`,
        size: 100,
      })),
    ];
    const result = scanFiles(files);
    expect(result.total).toBe(13299);
    expect(result.candidates).toHaveLength(99);
    expect(result.excluded.dependencies).toBe(13200);
  });
  it("keeps large eligible projects selectable and bounds the recommendation without dropping candidates", () => {
    const result = scanFiles(
      Array.from({ length: 300 }, (_, i) => ({
        name: `m${i}.ts`,
        size: 2000,
        webkitRelativePath: `project/src/m${i}.ts`,
      })),
    );
    expect(result.candidates).toHaveLength(300);
    const picked = recommendFiles(result.candidates);
    expect(picked.length).toBeLessThanOrEqual(100);
    expect(picked.reduce((n, f) => n + f.size, 0)).toBeLessThanOrEqual(120000);
  });
  it("supports explicit extra folder exclusions and reports oversized files", () => {
    expect(exclusionReason("app/generated/a.ts", ["generated"])).toBe("custom");
    const result = scanFiles([{ name: "big.py", size: 160001 }]);
    expect(result.excluded.oversized).toBe(1);
    expect(result.candidates).toHaveLength(0);
  });
});
