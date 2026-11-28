import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, delimiter, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import process from "node:process";
import console from "node:console";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const [major, minor] = process.versions.node.split(".").map(Number);
const localNode = join(
  root,
  ".tools",
  process.platform === "win32" ? "node.exe" : "node",
);
if (
  (major < 24 || (major === 24 && minor < 12)) &&
  existsSync(localNode) &&
  resolve(localNode) !== resolve(process.execPath)
) {
  const result = spawnSync(
    localNode,
    [fileURLToPath(import.meta.url), ...process.argv.slice(2)],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        PATH: `${join(root, ".tools")}${delimiter}${process.env.PATH ?? ""}`,
      },
    },
  );
  process.exit(result.status ?? 1);
}
const { loadEnv } = await import("vite");
const { productionIssues } = await import("./release-contract.ts");
const env = {
  ...loadEnv("production", root, "VITE_"),
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.startsWith("VITE_")),
  ),
};
function json(file, fallback) {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : fallback;
}
const config = json("firebase.json", {});
const rc = json(".firebaserc", {});
const issues = productionIssues(env, config, rc, process.versions.node);
if (issues.length) {
  console.error("Production release is blocked:");
  for (const issue of issues) console.error(`- ${issue}`);
  console.error(
    "Configure .env.production.local and the dedicated Hosting target. No deployment was attempted.",
  );
  process.exit(1);
}
const site = rc.targets[env.VITE_FIREBASE_PROJECT_ID].hosting.skillproof[0];
console.log(
  `Production configuration passed on Node ${process.versions.node}. Target: ${site}.web.app`,
);
if (process.argv.includes("--build")) {
  const result = spawnSync(
    process.execPath,
    [join(root, "node_modules", "vite", "bin", "vite.js"), "build"],
    { stdio: "inherit" },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
  const html = readFileSync("dist/index.html", "utf8");
  const worker = readFileSync("dist/service-worker.js", "utf8");
  const cached = /^const FILES = (.+);$/m.exec(worker)?.[1];
  if (!cached) throw new Error("Missing offline asset manifest.");
  const assets = JSON.parse(cached);
  if (
    !Array.isArray(assets) ||
    !assets.includes("index.html") ||
    !assets.some((file) => /\.js$/.test(file))
  )
    throw new Error("Incomplete offline asset manifest.");
  const outputRoot = resolve("dist");
  const files = assets.map((file) => {
    if (typeof file !== "string") throw new Error("Invalid asset name.");
    const path = resolve(outputRoot, file);
    if (relative(outputRoot, path).startsWith("..") || !existsSync(path))
      throw new Error("Built asset is missing or outside dist.");
    return {
      file,
      sha256: createHash("sha256").update(readFileSync(path)).digest("hex"),
    };
  });
  const referenced = [
    ...html.matchAll(/(?:src|href)="(\/assets\/[^"?]+)"/g),
  ].map((m) => m[1].slice(1));
  if (referenced.some((file) => !assets.includes(file)))
    throw new Error("An entry asset is not available offline.");
  const manifest = {
    builtAt: new Date().toISOString(),
    node: process.versions.node,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    hostingTarget: "skillproof",
    siteId: site,
    files,
  };
  mkdirSync(".release", { recursive: true });
  writeFileSync(".release/manifest.json", JSON.stringify(manifest, null, 2));
  console.log(
    `Verified ${files.length} offline build assets. Local manifest: .release/manifest.json`,
  );
  console.log(
    `Prepared command: firebase deploy --only hosting:skillproof --project ${env.VITE_FIREBASE_PROJECT_ID}`,
  );
  console.log("No files were uploaded and no deployment was performed.");
}
