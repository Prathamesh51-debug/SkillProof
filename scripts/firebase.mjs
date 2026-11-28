import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, delimiter } from "node:path";
import { spawnSync } from "node:child_process";
import process from "node:process";
import console from "node:console";

const root = fileURLToPath(new URL("../", import.meta.url));
const local = join(
  root,
  ".tools",
  process.platform === "win32" ? "node.exe" : "node",
);
const node = existsSync(local) ? local : process.execPath;
const cli = join(
  root,
  "node_modules",
  "firebase-tools",
  "lib",
  "bin",
  "firebase.js",
);
if (!existsSync(cli)) {
  console.error(
    "Install the locked development dependencies with npm ci first.",
  );
  process.exit(1);
}
const result = spawnSync(node, [cli, ...process.argv.slice(2)], {
  cwd: root,
  stdio: "inherit",
  env: {
    ...process.env,
    FIREBASE_CLI_DISABLE_TELEMETRY: "1",
    PATH: `${join(root, ".tools")}${delimiter}${process.env.PATH ?? ""}`,
  },
});
process.exit(result.status ?? 1);
