import { useState, type InputHTMLAttributes } from "react";
import { pathOf, recommendFiles, scanFiles } from "./import-policy";
export function ImportPicker({
  busy,
  onImport,
  onScan,
}: {
  busy: boolean;
  onImport: (files: File[], summary: string) => Promise<void>;
  onScan: () => void;
}) {
  const [raw, setRaw] = useState<File[]>([]);
  const [extra, setExtra] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [staged, setStaged] = useState(false);
  function changeSelection(next: string[]) {
    onScan();
    setSelected(next);
  }
  const scan = scanFiles(raw, extra.split(","));
  const matches = scan.candidates.filter((f) =>
    pathOf(f).toLowerCase().includes(query.toLowerCase()),
  );
  const visible = matches.slice(page * 50, page * 50 + 50);
  const picked = scan.candidates.filter((f) => selected.includes(pathOf(f)));
  const bytes = picked.reduce((n, f) => n + f.size, 0);
  const summary = `${scan.total} files discovered; ${scan.candidates.length} eligible source files; ${Object.entries(
    scan.excluded,
  )
    .map(([reason, n]) => `${n} ${reason}`)
    .join(", ")}.`;
  async function discover(list: FileList | null) {
    if (!list) return;
    onScan();
    const files = Array.from(list);
    const result = scanFiles(files, extra.split(","));
    setRaw(files);
    setQuery("");
    setPage(0);
    const recommended = recommendFiles(result.candidates);
    setSelected(recommended.map(pathOf));
    const small =
      result.candidates.length > 0 &&
      result.candidates.length <= 100 &&
      result.candidates.every((f) => f.size <= 40000) &&
      result.candidates.reduce((n, f) => n + f.size, 0) <= 120000;
    setStaged(!small);
    if (small)
      await onImport(
        result.candidates,
        `${result.total} discovered; ${result.total - result.candidates.length} excluded before reading.`,
      );
  }
  return (
    <>
      <p>
        Dependency folders, environments, secrets, caches, bundles and lockfiles
        are excluded before reading file contents. Large folders open a
        source-selection step instead of failing.
      </p>
      <label>
        Extra excluded folder names
        <input
          value={extra}
          placeholder="generated, fixtures, archive"
          disabled={busy}
          onChange={(e) => {
            onScan();
            setExtra(e.target.value);
            setSelected([]);
            setStaged(raw.length > 0);
            setPage(0);
          }}
        />
      </label>
      <label>
        Choose project folder
        <input
          type="file"
          multiple
          {...({
            webkitdirectory: "",
          } as InputHTMLAttributes<HTMLInputElement>)}
          disabled={busy}
          onChange={(e) => void discover(e.target.files)}
        />
      </label>
      <label>
        Choose source files
        <input
          type="file"
          multiple
          disabled={busy}
          onChange={(e) => void discover(e.target.files)}
        />
      </label>
      {raw.length > 0 && <p role="status">{summary}</p>}
      {staged && (
        <section aria-label="Source selection before reading">
          <h3>Choose the source to read</h3>
          <p>
            The recommendation favours source directories and fits a bounded
            session; it does not represent the entire project. Filtering and
            recommendations use filenames and sizes only. Only files you confirm
            are read.
          </p>
          <p>
            {picked.length} selected · {bytes.toLocaleString()} bytes. At most
            100 files and 480,000 bytes before reading; final limits are 40,000
            characters per file and 120,000 total.
          </p>
          <button
            disabled={busy}
            onClick={() =>
              changeSelection(recommendFiles(scan.candidates).map(pathOf))
            }
          >
            Recommend source selection
          </button>
          <button disabled={busy} onClick={() => changeSelection([])}>
            Clear source selection
          </button>
          <label>
            Filter source paths
            <input
              value={query}
              disabled={busy}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="src/agent or .py"
            />
          </label>
          <button
            disabled={busy}
            onClick={() =>
              changeSelection(
                Array.from(new Set([...selected, ...visible.map(pathOf)])),
              )
            }
          >
            Select visible files
          </button>
          {visible.map((f) => (
            <label key={pathOf(f)} style={{ overflowWrap: "anywhere" }}>
              <input
                type="checkbox"
                disabled={busy}
                checked={selected.includes(pathOf(f))}
                onChange={(e) =>
                  changeSelection(
                    e.target.checked
                      ? [...selected, pathOf(f)]
                      : selected.filter((p) => p !== pathOf(f)),
                  )
                }
              />
              {pathOf(f)} · {f.size.toLocaleString()} bytes
            </label>
          ))}
          <p>
            {matches.length} matching source files · page {page + 1} of{" "}
            {Math.max(1, Math.ceil(matches.length / 50))}
          </p>
          <button
            disabled={busy || page === 0}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous files
          </button>
          <button
            disabled={busy || (page + 1) * 50 >= matches.length}
            onClick={() => setPage((p) => p + 1)}
          >
            Next files
          </button>
          <button
            className="primary"
            disabled={
              busy || !picked.length || picked.length > 100 || bytes > 480000
            }
            onClick={() => void onImport(picked, summary)}
          >
            Read selected source files
          </button>
          {!scan.candidates.length && (
            <p>
              No supported source remains. Choose a source folder or adjust
              extra exclusions.
            </p>
          )}
        </section>
      )}
    </>
  );
}
