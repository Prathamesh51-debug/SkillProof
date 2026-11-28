import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, delimiter } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import process from "node:process";
import console from "node:console";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
if (process.argv.includes("--probe")) {
  const origin = "http://127.0.0.1:5198";
  const html = await fetch(origin);
  assert.equal(html.status, 200);
  assert.match(html.headers.get("cache-control") ?? "", /no-cache/);
  assert.equal(html.headers.get("x-content-type-options"), "nosniff");
  assert.equal(
    html.headers.get("referrer-policy"),
    "strict-origin-when-cross-origin",
  );
  const entry = await html.text();
  const asset = /src="(\/assets\/[^"?]+\.js)"/.exec(entry)?.[1];
  assert.ok(asset, "Missing entry script");
  assert.equal((await fetch(origin + asset)).status, 200);
  const worker = await fetch(origin + "/service-worker.js");
  assert.equal(worker.status, 200);
  assert.match(worker.headers.get("content-type") ?? "", /javascript/);
  assert.match(worker.headers.get("cache-control") ?? "", /no-cache/);
  const manifest = /^const FILES = (.+);$/m.exec(await worker.text())?.[1];
  assert.ok(manifest);
  const assets = JSON.parse(manifest);
  for (const file of assets)
    assert.equal(
      (await fetch(`${origin}/${file}`)).status,
      200,
      `Missing cached asset: ${file}`,
    );
  assert.equal((await fetch(origin + "/assets/missing-script.js")).status, 404);
  mkdirSync(".release", { recursive: true });
  writeFileSync(
    ".release/hosting-check.json",
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        node: process.versions.node,
        origin,
        assetsVerified: assets.length,
        checks: [
          "entry",
          "cache headers",
          "security headers",
          "worker MIME",
          "offline assets",
          "missing script 404",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "Firebase Hosting emulator checks passed. No deployment was performed.",
  );
} else {
  if (!existsSync("dist/index.html"))
    throw new Error("Build the application before checking Hosting.");
  const localNode = join(
    root,
    ".tools",
    process.platform === "win32" ? "node.exe" : "node",
  );
  const node = existsSync(localNode) ? localNode : process.execPath;
  const cli = join(
    root,
    "node_modules",
    "firebase-tools",
    "lib",
    "bin",
    "firebase.js",
  );
  if (!existsSync(cli))
    throw new Error("Install the locked Firebase CLI with npm ci.");
  const original = JSON.parse(readFileSync("firebase.json", "utf8"));
  mkdirSync(".release", { recursive: true });
  const config = {
    hosting: {
      site: "demo-skillproof",
      public: "dist",
      headers: original.hosting.headers,
    },
    emulators: {
      hosting: { host: "127.0.0.1", port: 5198 },
      ui: { enabled: false },
      singleProjectMode: true,
    },
  };
  const configPath = join(root, ".firebase-emulator.local.json");
  writeFileSync(configPath, JSON.stringify(config, null, 2));
  const result = spawnSync(
    node,
    [
      cli,
      "emulators:exec",
      "--project",
      "demo-skillproof",
      "--config",
      configPath,
      "--only",
      "hosting",
      "--non-interactive",
      "node scripts/hosting-verify.mjs --probe",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        FIREBASE_CLI_DISABLE_TELEMETRY: "1",
        PATH: `${join(root, ".tools")}${delimiter}${process.env.PATH ?? ""}`,
      },
    },
  );
  process.exit(result.status ?? 1);
}
