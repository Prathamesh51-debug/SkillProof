export type Exclusion =
  | "dependencies"
  | "generated"
  | "private"
  | "unsupported"
  | "oversized"
  | "empty"
  | "invalid"
  | "custom";
export interface FileMetadata {
  name: string;
  webkitRelativePath?: string;
  size: number;
}
const dependencies = new Set([
  "node_modules",
  ".node_modules",
  "bower_components",
  "vendor",
  "venv",
  ".venv",
  "env",
  ".env",
  "site-packages",
  "dist-packages",
  "__pypackages__",
  "pods",
]);
const generated = new Set([
  "dist",
  "build",
  "out",
  "target",
  "coverage",
  "__pycache__",
  ".next",
  ".nuxt",
  ".output",
  ".cache",
  ".turbo",
  ".parcel-cache",
  ".svelte-kit",
  ".angular",
  ".pytest_cache",
  ".mypy_cache",
  ".ruff_cache",
  ".tox",
  ".gradle",
  "obj",
]);
export function pathOf(file: FileMetadata) {
  return file.webkitRelativePath || file.name;
}
export function exclusionReason(
  path: string,
  extraFolders: string[] = [],
): Exclusion | undefined {
  const segments = path.split("/");
  const lower = segments.map((s) => s.toLowerCase());
  const base = lower.at(-1) ?? "";
  if (
    path.length > 250 ||
    path.includes("\\") ||
    path.startsWith("/") ||
    segments.some((s) => !s || s === ".." || s === ".")
  )
    return "invalid";
  if (lower.slice(0, -1).some((s) => dependencies.has(s)))
    return "dependencies";
  if (lower.slice(0, -1).some((s) => generated.has(s))) return "generated";
  if (
    lower.some((s) => s.startsWith(".")) ||
    lower.some((s) =>
      /(^|[._-])(secrets?|credentials?|tokens?|service[-_]?account|private[-_]?key)([._-]|$)/.test(
        s,
      ),
    ) ||
    /\.(pem|key|p12|pfx|keystore|jks)$/.test(base)
  )
    return "private";
  if (
    lower
      .slice(0, -1)
      .some((s) => extraFolders.map((v) => v.trim().toLowerCase()).includes(s))
  )
    return "custom";
  if (
    /^(package-lock\.json|npm-shrinkwrap\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?|poetry\.lock|uv\.lock|pipfile\.lock|composer\.lock|cargo\.lock|gemfile\.lock)$/.test(
      base,
    ) ||
    /\.(min\.(js|css)|map|tsbuildinfo|generated\.[^.]+|g\.cs)$/.test(base)
  )
    return "generated";
  if (
    !/\.(py|ts|tsx|js|jsx|mjs|cjs|java|kt|go|rs|rb|php|c|cpp|h|hpp|cs|swift|scala|sql|sh|md|txt|json|toml|yaml|yml|html|css|vue|svelte|ipynb|dart|lua|r|jl|ex|exs|erl|clj|hs|fs|fsx)$/i.test(
      base,
    )
  )
    return "unsupported";
}
export function scanFiles<T extends FileMetadata>(
  files: T[],
  extraFolders: string[] = [],
) {
  const excluded: Record<Exclusion, number> = {
    dependencies: 0,
    generated: 0,
    private: 0,
    unsupported: 0,
    oversized: 0,
    empty: 0,
    invalid: 0,
    custom: 0,
  };
  const candidates: T[] = [];
  for (const file of files) {
    const reason =
      exclusionReason(pathOf(file), extraFolders) ??
      (file.size === 0
        ? "empty"
        : file.size > 160000
          ? "oversized"
          : undefined);
    if (reason) excluded[reason]++;
    else candidates.push(file);
  }
  candidates.sort((a, b) => pathOf(a).localeCompare(pathOf(b)));
  return { total: files.length, candidates, excluded };
}
export function recommendFiles<T extends FileMetadata>(files: T[]): T[] {
  const score = (f: T) => {
    const p = pathOf(f).toLowerCase();
    return /\/(src|app|lib)\//.test(p)
      ? 0
      : /\.(md|json|toml|yaml|yml)$/.test(p)
        ? 2
        : 1;
  };
  const sorted = [...files].sort(
    (a, b) => score(a) - score(b) || pathOf(a).localeCompare(pathOf(b)),
  );
  let bytes = 0;
  const picked: T[] = [];
  for (const file of sorted)
    if (
      file.size <= 40000 &&
      picked.length < 100 &&
      bytes + file.size <= 120000
    ) {
      picked.push(file);
      bytes += file.size;
    }
  return picked;
}
