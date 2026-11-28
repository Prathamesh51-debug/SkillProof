import { describe, expect, it } from "vitest";
import { productionIssues } from "../scripts/release-contract";

const env = {
  VITE_FIREBASE_API_KEY: "configured-web-key",
  VITE_FIREBASE_PROJECT_ID: "skillproof-demo",
  VITE_FIREBASE_APP_ID: "1:123456:web:abcdef",
  VITE_APPCHECK_SITE_KEY: "6LconfiguredPublicSiteKey",
  VITE_APPCHECK_LOCAL_DEBUG: "false",
};
const hosting = { hosting: { target: "skillproof", public: "dist" } };
const targets = {
  targets: {
    "skillproof-demo": { hosting: { skillproof: ["skillproof-demo"] } },
  },
};

describe("production release gates", () => {
  it("accepts a complete dedicated production configuration", () => {
    expect(productionIssues(env, hosting, targets, "24.22.3")).toEqual([]);
  });
  it("blocks missing site keys, debug mode and old Node", () => {
    const issues = productionIssues(
      { ...env, VITE_APPCHECK_SITE_KEY: "", VITE_APPCHECK_LOCAL_DEBUG: "true" },
      hosting,
      targets,
      "24.11.1",
    );
    expect(issues).toContain(
      "VITE_APPCHECK_SITE_KEY is missing or a placeholder.",
    );
    expect(issues).toContain("Production App Check debug mode must be false.");
    expect(issues).toContain("Node 24.12 or newer is required.");
  });
  it("blocks an unbound target and protects the existing Threadmark site", () => {
    expect(productionIssues(env, hosting, {}, "24.22.3")).toContain(
      "Bind exactly one site to Hosting target skillproof for the configured Firebase project.",
    );
    const unsafe = {
      targets: {
        "skillproof-demo": { hosting: { skillproof: ["threadmark-ec9cb"] } },
      },
    };
    expect(productionIssues(env, hosting, unsafe, "24.22.3")).toContain(
      "The existing Threadmark Hosting site must not be overwritten.",
    );
  });
  it("does not include configuration values in errors", () => {
    const issues = productionIssues(
      { ...env, VITE_FIREBASE_API_KEY: "private-example-marker" },
      { hosting: {} },
      {},
      "20.0.0",
    );
    expect(issues.join(" ")).not.toContain("private-example-marker");
  });
});
