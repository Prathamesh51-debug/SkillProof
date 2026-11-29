import { useEffect, useId, useRef } from "react";
import type { Lesson } from "./lessons";
import type { SourceFile } from "./model";

type Evidence = Lesson["evidence"][number];

export function sourceLineNumber(text: string, offset: number) {
  return text.slice(0, offset).split(/\r\n|\r|\n/u).length;
}

export function SourceViewer({
  file,
  evidence,
  onClose,
}: {
  file: SourceFile;
  evidence: Evidence;
  onClose: () => void;
}) {
  const headingId = useId();
  const viewer = useRef<HTMLElement>(null);
  const code = useRef<HTMLPreElement>(null);
  useEffect(() => {
    viewer.current?.focus();
    const snippet = code.current?.querySelector("mark");
    if (snippet && code.current)
      code.current.scrollTop +=
        snippet.getBoundingClientRect().top -
        code.current.getBoundingClientRect().top -
        16;
  }, [evidence]);

  const quoteStart = evidence.startUtf16;
  const quoteEnd = quoteStart + evidence.quote.length;
  const lines = [...file.text.matchAll(/([^\r\n]*)(\r\n|\r|\n|$)/gu)];
  return (
    <section
      ref={viewer}
      className="source-viewer"
      aria-labelledby={headingId}
      tabIndex={-1}
    >
      <h4 id={headingId}>Original source</h4>
      <p>
        <code>{file.path}</code>
      </p>
      <button onClick={onClose}>Close source</button>
      <pre
        ref={code}
        className="source-lines"
        tabIndex={0}
        aria-label="Code with line numbers"
      >
        <code>
          {lines.map((match, index) => {
            const [whole, line = ""] = match;
            const offset = match.index;
            const from = Math.max(0, quoteStart - offset);
            const to = Math.min(line.length, quoteEnd - offset);
            const highlighted =
              offset < quoteEnd && offset + whole.length > quoteStart;
            return (
              <span className="source-line" key={offset}>
                <span className="source-line-number" aria-hidden="true">
                  {index + 1}
                </span>
                <span className="source-line-code">
                  {highlighted ? (
                    <>
                      {line.slice(0, from)}
                      <mark className="source-line-highlight">
                        {line.slice(from, to)}
                      </mark>
                      {line.slice(Math.max(from, to))}
                    </>
                  ) : (
                    line
                  )}
                </span>
              </span>
            );
          })}
        </code>
      </pre>
    </section>
  );
}
