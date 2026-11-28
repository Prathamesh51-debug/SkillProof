type Environment = Record<string, string | undefined>;
type HostingConfig = { hosting?: { target?: string; public?: string } };
type Targets = {
  targets?: Record<string, { hosting?: Record<string, string[]> }>;
};

export function productionIssues(
  env: Environment,
  config: HostingConfig,
  rc: Targets,
  nodeVersion: string,
): string[] {
  const issues: string[] = [];
  const [major = 0, minor = 0] = nodeVersion
    .replace(/^v/, "")
    .split(".")
    .map(Number);
  if (major < 24 || (major === 24 && minor < 12))
    issues.push("Node 24.12 or newer is required.");
  for (const key of [
    "VITE_FIREBASE_API_KEY",
    "VITE_FIREBASE_PROJECT_ID",
    "VITE_FIREBASE_APP_ID",
    "VITE_APPCHECK_SITE_KEY",
  ]) {
    const value = env[key]?.trim();
    if (!value || /^(your[_ -]|replace|todo|synthetic|example)/i.test(value))
      issues.push(`${key} is missing or a placeholder.`);
  }
  if (env.VITE_APPCHECK_LOCAL_DEBUG !== "false")
    issues.push("Production App Check debug mode must be false.");
  if (
    config.hosting?.target !== "skillproof" ||
    config.hosting.public !== "dist"
  )
    issues.push(
      "Hosting must use the dedicated skillproof target and dist directory.",
    );
  const project = env.VITE_FIREBASE_PROJECT_ID ?? "";
  const sites = rc.targets?.[project]?.hosting?.skillproof;
  if (
    !sites ||
    sites.length !== 1 ||
    !/^[a-z0-9][a-z0-9-]{3,29}$/.test(sites[0] ?? "")
  )
    issues.push(
      "Bind exactly one site to Hosting target skillproof for the configured Firebase project.",
    );
  if (sites?.includes("threadmark-ec9cb"))
    issues.push(
      "The existing Threadmark Hosting site must not be overwritten.",
    );
  return issues;
}
