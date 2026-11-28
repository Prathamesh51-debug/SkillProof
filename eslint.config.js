import eslint from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      ".npm/",
      ".release/",
      ".tools/",
      "dist",
      "coverage",
      "playwright-report",
      "test-results",
    ],
  },
  eslint.configs.recommended,
  {
    files: ["src/service-worker.js"],
    languageOptions: {
      globals: {
        self: "readonly",
        caches: "readonly",
        fetch: "readonly",
        URL: "readonly",
      },
    },
  },
  tseslint.configs.recommended,
  {
    files: ["scripts/*.mjs"],
    languageOptions: {
      globals: {
        fetch: "readonly",
        Buffer: "readonly",
        URL: "readonly",
        AbortSignal: "readonly",
        TextDecoder: "readonly",
      },
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ...reactHooks.configs.flat.recommended,
  },
);
