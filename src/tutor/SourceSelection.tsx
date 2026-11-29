import { useId, useState } from "react";
import type { SourceFile } from "./model";

export function SourceSelection({
  files,
  selected,
  busy,
  onToggle,
}: {
  files: SourceFile[];
  selected: string[];
  busy: boolean;
  onToggle: (path: string, checked: boolean) => void;
}) {
  const [previewPath, setPreviewPath] = useState<string>();
  const previewId = useId();
  const preview = files.find((file) => file.path === previewPath);
  const included = new Set(selected);
  const folders = new Map<string, SourceFile[]>();
  for (const file of files) {
    const separator = file.path.lastIndexOf("/");
    const folder = separator < 0 ? "" : file.path.slice(0, separator);
    const group = folders.get(folder);
    if (group) group.push(file);
    else folders.set(folder, [file]);
  }

  return (
    <details className="source-selection" open>
      <summary>Included files · {selected.length} selected</summary>
      <div
        className="source-file-list"
        role="region"
        aria-label="Imported source files"
        tabIndex={0}
      >
        {Array.from(folders, ([folder, group]) => (
          <fieldset className="source-folder" key={folder}>
            <legend>{folder || "Top-level files"}</legend>
            {group.map((file) => {
              const expanded = preview?.path === file.path;
              return (
                <div className="source-file" key={file.path}>
                  <label>
                    <input
                      type="checkbox"
                      aria-label={file.path}
                      checked={included.has(file.path)}
                      disabled={busy}
                      onChange={(event) =>
                        onToggle(file.path, event.target.checked)
                      }
                    />
                    <span>
                      {file.path.slice(folder ? folder.length + 1 : 0)}
                    </span>
                  </label>
                  <button
                    type="button"
                    aria-label={
                      (expanded ? "Hide preview of " : "Preview ") + file.path
                    }
                    aria-controls={expanded ? previewId : undefined}
                    aria-expanded={expanded}
                    onClick={() =>
                      setPreviewPath(expanded ? undefined : file.path)
                    }
                  >
                    {expanded ? "Hide preview" : "Preview"}
                  </button>
                </div>
              );
            })}
          </fieldset>
        ))}
      </div>
      {preview && (
        <section
          className="source-preview"
          id={previewId}
          aria-label={"Preview of " + preview.path}
        >
          <h4>{preview.path}</h4>
          <pre tabIndex={0}>
            <code>{preview.text}</code>
          </pre>
        </section>
      )}
    </details>
  );
}
