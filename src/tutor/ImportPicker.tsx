import { useId, useRef, useState, type InputHTMLAttributes } from "react";
import { demoSource } from "./demo-source";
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
  const folderInput = useRef<HTMLInputElement>(null);
  const filesInput = useRef<HTMLInputElement>(null);
  const folderHint = useId();
  const filesHint = useId();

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
  const exclusions = Object.entries(scan.excluded)
    .filter(([, count]) => count > 0)
    .map(([reason, count]) => `${count} ${reason}`)
    .join(", ");
  const summary = `${scan.total} files discovered. ${scan.candidates.length} eligible source files.${exclusions ? ` Skipped ${exclusions}.` : ""}`;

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
        `${result.total} discovered. ${result.total - result.candidates.length} excluded before reading.`,
      );
  }

  async function importDemo() {
    onScan();
    setRaw([]);
    setSelected([]);
    setQuery("");
    setPage(0);
    setStaged(false);
    if (folderInput.current) folderInput.current.value = "";
    if (filesInput.current) filesInput.current.value = "";
    await onImport([demoSource()], "Bundled demo project.");
  }

  return (
    <>
      <div className="source-demo">
        <button
          type="button"
          className="primary"
          disabled={busy}
          onClick={() => void importDemo()}
        >
          Try demo project
        </button>
        <p>Explore a small Python project that routes support tickets.</p>
      </div>
      <section className="source-choices" aria-label="Import your own source">
        <div className="source-choice">
          <label>
            Choose project folder
            <input
              ref={folderInput}
              type="file"
              multiple
              {...({
                webkitdirectory: "",
              } as InputHTMLAttributes<HTMLInputElement>)}
              aria-describedby={folderHint}
              disabled={busy}
              onChange={(e) => void discover(e.target.files)}
            />
          </label>
          <p id={folderHint}>
            Choose a folder to scan its files and subfolders.
          </p>
        </div>
        <div className="source-choice">
          <label>
            Choose source files
            <input
              ref={filesInput}
              type="file"
              multiple
              aria-describedby={filesHint}
              disabled={busy}
              onChange={(e) => void discover(e.target.files)}
            />
          </label>
          <p id={filesHint}>Choose one or more files for a smaller lesson.</p>
        </div>
      </section>
      <p>
        SkillProof skips dependency folders, generated files and common secret
        filenames before reading contents. Large folders let you narrow the
        selection first.
      </p>
      <details>
        <summary>Advanced import options</summary>
        <label>
          Extra excluded folder names
          <input
            value={extra}
            placeholder="generated, fixtures, archive"
            disabled={busy}
            onChange={(e) => {
              setExtra(e.target.value);
              if (raw.length) {
                changeSelection([]);
                setStaged(true);
                setPage(0);
              }
            }}
          />
        </label>
      </details>
      {raw.length > 0 && <p role="status">{summary}</p>}
      {staged && (
        <section aria-label="Source selection before reading">
          <h3>Choose the source to read</h3>
          <p>
            The recommendation picks a subset of eligible files, prioritising
            source folders. File names and sizes guide the selection. Only the
            files you confirm are read.
          </p>
          <p>
            {picked.length} selected · {bytes.toLocaleString()} bytes. The
            selection can include up to 100 files and 480,000 bytes before
            reading. Text limits are 40,000 characters per file and 120,000
            total.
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
          {visible.length > 0 && (
            <div
              className="source-file-list"
              role="region"
              aria-label="Eligible source paths on this page"
              tabIndex={0}
            >
              {visible.map((f) => (
                <div className="source-file" key={pathOf(f)}>
                  <label>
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
                    <span>
                      {pathOf(f)} · {f.size.toLocaleString()} bytes
                    </span>
                  </label>
                </div>
              ))}
            </div>
          )}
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
