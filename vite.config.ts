import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

function offlineShell(): Plugin {
  return {
    name: "skillproof-offline",
    apply: "build",
    generateBundle: {
      order: "post",
      handler(_options, bundle) {
        const files = Object.keys(bundle).filter((name) =>
          /^(index\.html|assets\/.+\.(js|css))$/.test(name),
        );
        const hash = createHash("sha256");
        for (const file of files) {
          const item = bundle[file]!;
          hash.update(item.type === "chunk" ? item.code : item.source);
        }
        const worker = readFileSync(
          new URL("./src/service-worker.js", import.meta.url),
          "utf8",
        );
        hash.update(worker);
        this.emitFile({
          type: "asset",
          fileName: "service-worker.js",
          source: `const VERSION = '${hash.digest("hex").slice(0, 16)}';\nconst FILES = ${JSON.stringify(files)};\n${worker}`,
        });
      },
    },
  };
}
export default defineConfig({
  plugins: [react(), offlineShell()],
  server: { host: "127.0.0.1", port: 5195, strictPort: true },
  preview: { host: "127.0.0.1", port: 5196, strictPort: true },
  test: { include: ["src/**/*.test.ts"] },
});
