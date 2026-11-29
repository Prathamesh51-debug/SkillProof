import { useEffect, useRef, useState } from "react";
import { projectById } from "./curriculum";
import {
  advance,
  currentRun,
  editCode,
  isPassing,
  recordHelp,
  retentionDue,
  saveExplanation,
  savePrediction,
  saveRun,
  taskFor,
  type Session,
} from "./domain";
import { store } from "./store";
import { runCode } from "./runner";
import { CoachPanel } from "./ai/CoachPanel";

export interface CoachingProps {
  session: Session;
  code: string;
  explanation: string;
  prediction: string;
  prepare: (kind: "device" | "cloud") => Promise<Session>;
}
export function Workspace({
  session,
  onSaved,
}: {
  session: Session;
  onSaved: (s: Session) => void;
}) {
  const project = projectById(session.id);
  const task = taskFor(session);
  const [code, setCode] = useState(session.code);
  const [explanation, setExplanation] = useState(session.explanation);
  const [prediction, setPrediction] = useState(session.prediction);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [hintCount, setHintCount] = useState(0);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [savedVersion, setSavedVersion] = useState(session.version);
  const current = useRef(session);
  const running = useRef<AbortController | undefined>(undefined);
  const saves = useRef(new Set<Promise<unknown>>());
  const saveError = useRef<string | undefined>(undefined);
  const active = useRef(true);
  const dirty =
    code !== session.code ||
    explanation !== session.explanation ||
    prediction !== session.prediction ||
    savedVersion < session.version;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    const leave = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      clearInterval(timer);
      window.removeEventListener("beforeunload", leave);
    };
  }, [dirty]);
  useEffect(
    () => () => {
      active.current = false;
      running.current?.abort();
    },
    [],
  );
  async function persist(next: Session, optimistic = false) {
    if (saveError.current) throw new Error(saveError.current);
    const old = current.current;
    current.current = next;
    if (optimistic && active.current) onSaved(next);
    const operation = store.save(next, old.version);
    saves.current.add(operation);
    try {
      await operation;
      if (active.current) {
        setSavedVersion((v) => Math.max(v, next.version));
        if (current.current.version === next.version) onSaved(next);
      }
      return next;
    } catch (e) {
      saveError.current =
        e instanceof Error
          ? e.message
          : "Could not save your draft. Copy it before reloading.";
      if (active.current) setMessage(saveError.current);
      throw e;
    } finally {
      saves.current.delete(operation);
    }
  }
  function draft(next: Session) {
    void persist(next, true).catch(() => {});
  }
  async function flush() {
    await Promise.all([...saves.current]);
    if (saveError.current) throw new Error(saveError.current);
    return current.current;
  }
  async function action(fn: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      if (active.current)
        setMessage(
          e instanceof Error
            ? e.message
            : "Could not save. Allow browser storage and try again.",
        );
    } finally {
      if (active.current) setBusy(false);
    }
  }
  async function run() {
    await action(async () => {
      const s = await flush();
      const controller = new AbortController();
      running.current = controller;
      const result = await runCode(s.code, taskFor(s).cases, {
        signal: controller.signal,
      });
      if (!active.current) return;
      await persist(
        saveRun(current.current, {
          ...result,
          taskId: taskFor(s).id,
          revision: s.revision,
        }),
      );
      setMessage("Checks saved for this code revision.");
    });
  }
  async function prepare(kind: "device" | "cloud") {
    if (busy) throw new Error("Wait for the current save or test run.");
    const s = await flush();
    return persist(recordHelp(s, kind));
  }
  async function authoredHint() {
    await action(async () => {
      await flush();
      await persist(recordHelp(current.current, "authored"));
      setHintCount((n) => Math.min(task.hints.length, n + 1));
    });
  }
  const runResult = !dirty ? currentRun(session) : undefined;
  const passed = !dirty && isPassing(session);
  const practiceReady =
    session.stage !== "practice" ||
    (explanation.trim().length >= 30 &&
      prediction === project.prediction.answer);
  const stageIndex =
    session.stage === "practice" ? 1 : session.stage === "transfer" ? 2 : 3;
  return (
    <div className="workspace">
      <div className="workspace-heading">
        <div>
          <a className="back-link" href="#/projects">
            All projects
          </a>
          <h1>{project.title}</h1>
          <p>{project.concept}</p>
        </div>
        <ol className="stage-track" aria-label="Learning stages">
          {[
            "Understand & practise",
            "Independent challenge",
            "Retention check",
          ].map((label, i) => (
            <li
              key={label}
              aria-current={stageIndex === i + 1 ? "step" : undefined}
              className={
                stageIndex > i + 1 || session.stage === "complete" ? "done" : ""
              }
            >
              <span>
                {stageIndex > i + 1 || session.stage === "complete"
                  ? "✓"
                  : i + 1}
              </span>
              {label}
            </li>
          ))}
        </ol>
      </div>
      {message && (
        <div className="notice" role="status">
          {message}
        </div>
      )}
      {session.stage === "waiting" || session.stage === "complete" ? (
        <section className="completion">
          <div className="completion-symbol" aria-hidden="true">
            {session.stage === "complete" ? "✓" : "◷"}
          </div>
          <h2>
            {session.stage === "complete"
              ? "You completed this learning loop"
              : "Come back with fresh eyes"}
          </h2>
          <p>
            {session.stage === "complete"
              ? "You passed the authored practice, transfer and delayed checks. Your history records the attempts and practice assistance used."
              : "You passed a new challenge with in-app coaching disabled. The next check opens 24 hours after that pass."}
          </p>
          {session.stage === "waiting" && (
            <>
              <p className="due-time">
                Opens {new Date(retentionDue(session)!).toLocaleString()}
              </p>
              <button
                className="primary"
                disabled={busy || now < retentionDue(session)!}
                onClick={() =>
                  void action(async () => {
                    await persist(advance(current.current));
                  })
                }
              >
                Start retention check
              </button>
            </>
          )}
          <a className="button" href="#/progress">
            View learning record
          </a>
          <p className="subtle">
            External assistance is not monitored. Passing these cases is not a
            certificate of general proficiency.
          </p>
        </section>
      ) : (
        <div className="workbench-grid">
          <aside className="brief-column">
            {session.stage === "practice" ? (
              <section className="panel original-panel">
                <div className="panel-label">
                  <span className="step-number">1</span>
                  <h2>Understand the starting point</h2>
                </div>
                <pre className="source-code">
                  <code>{project.original}</code>
                </pre>
                <label htmlFor="explanation">Your explanation</label>
                <p className="field-help" id="explain-help">
                  In your own words, what does this code do and what does it
                  miss? This is your reflection, not an automatically graded
                  answer.
                </p>
                <textarea
                  id="explanation"
                  aria-describedby="explain-help"
                  rows={4}
                  maxLength={2000}
                  value={explanation}
                  disabled={busy}
                  onChange={(e) => {
                    setExplanation(e.target.value);
                    draft(saveExplanation(current.current, e.target.value));
                  }}
                  placeholder="Walk through one input…"
                />
                <fieldset className="prediction" disabled={busy}>
                  <legend>{project.prediction.question}</legend>
                  {project.prediction.options.map((option) => (
                    <label
                      className={`radio-option ${prediction === option ? "selected" : ""}`}
                      key={option}
                    >
                      <input
                        type="radio"
                        name="prediction"
                        value={option}
                        checked={prediction === option}
                        onChange={() => {
                          setPrediction(option);
                          draft(savePrediction(current.current, option));
                        }}
                      />
                      {option}
                    </label>
                  ))}
                </fieldset>
                {session.prediction && (
                  <p className="prediction-feedback">
                    {session.prediction === project.prediction.answer
                      ? "Correct. "
                      : "Revisit your prediction. "}
                    {project.prediction.explanation}
                  </p>
                )}
              </section>
            ) : (
              <section className="independence-note">
                <span className="independent-icon" aria-hidden="true">
                  ◇
                </span>
                <h2>Your turn, independently</h2>
                <p>
                  A different requirement, the same underlying ideas. In-app
                  coaching and solutions are disabled for this stage.
                </p>
                <p>
                  Try it without external help. The record cannot verify whether
                  other tools were used.
                </p>
              </section>
            )}
            <section className="panel task-brief">
              <div className="panel-label">
                <span className="step-number">
                  {session.stage === "practice" ? "2" : "↳"}
                </span>
                <h2>{task.title}</h2>
              </div>
              <p>{task.goal}</p>
              <code className="signature">{task.signature}</code>
              <details>
                <summary>Example input & expected output</summary>
                <pre>{JSON.stringify(task.cases[0]!.input, null, 2)}</pre>
                <p>
                  Expected:{" "}
                  <code>{JSON.stringify(task.cases[0]!.expected)}</code>
                </p>
              </details>
            </section>
          </aside>
          <section className="editor-column" aria-label="Code and feedback">
            <div className="editor-shell">
              <div className="editor-toolbar">
                <span>
                  <i aria-hidden="true" /> challenge.js
                </span>
                <span>JavaScript · function solve</span>
              </div>
              <label className="sr-only" htmlFor="code">
                Your JavaScript
              </label>
              <textarea
                id="code"
                className="code-editor"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  draft(editCode(current.current, e.target.value));
                }}
                maxLength={12000}
                disabled={busy}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                autoCorrect="off"
                rows={15}
              />
              <div className="editor-actions">
                <span>
                  {dirty
                    ? "Unsaved changes"
                    : `Saved · revision ${session.revision}`}
                </span>
                <div>
                  <button
                    disabled={busy}
                    onClick={() =>
                      void action(async () => {
                        await flush();
                        setMessage("Draft saved on this device.");
                      })
                    }
                  >
                    Save draft
                  </button>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => void run()}
                  >
                    {busy ? "Working…" : "Run checks"}
                  </button>
                  {busy && (
                    <button onClick={() => running.current?.abort()}>
                      Cancel run
                    </button>
                  )}
                </div>
              </div>
            </div>
            <p className="editor-footnote">
              Drafts save automatically on this device. Running checks waits for
              pending saves. Code runs with network access blocked.
            </p>
            <section
              className={`results-panel ${passed ? "passed" : ""}`}
              aria-live="polite"
            >
              <div className="results-heading">
                <h2>
                  {runResult
                    ? `${runResult.results.filter((c) => c.passed).length} of ${runResult.results.length} checks passed`
                    : "Check your implementation"}
                </h2>
                {runResult && <span>{Math.round(runResult.elapsedMs)} ms</span>}
              </div>
              {runResult ? (
                <ul className="test-results">
                  {runResult.results.map((c) => (
                    <li key={c.name}>
                      <span
                        className={c.passed ? "test-pass" : "test-fail"}
                        aria-label={c.passed ? "Passed" : "Failed"}
                      >
                        {c.passed ? "✓" : "×"}
                      </span>
                      <div>
                        <b>{c.name}</b>
                        {!c.passed && <p>{c.detail}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  Run the authored cases to check behavior, including boundary
                  conditions. Editing invalidates the current results.
                </p>
              )}
              {passed && (
                <div className="next-step">
                  <p>
                    {session.stage === "practice"
                      ? practiceReady
                        ? "Your explanation, prediction and code checks are ready."
                        : "Complete the remaining reflection steps to unlock the independent challenge."
                      : "You passed every authored case for this challenge."}
                  </p>
                  {session.stage === "practice" && !practiceReady && (
                    <ul>
                      {explanation.trim().length < 30 && (
                        <li>
                          Write at least 30 characters explaining the original
                          code.
                        </li>
                      )}
                      {prediction !== project.prediction.answer && (
                        <li>Select the original code’s correct output.</li>
                      )}
                    </ul>
                  )}
                  <button
                    className="primary"
                    disabled={busy || !practiceReady}
                    onClick={() =>
                      void action(async () => {
                        const s = await flush();
                        await persist(advance(s));
                      })
                    }
                  >
                    {session.stage === "practice"
                      ? "Start independent challenge"
                      : session.stage === "transfer"
                        ? "Schedule retention check"
                        : "Finish learning loop"}
                  </button>
                </div>
              )}
            </section>
            {session.stage === "practice" && (
              <>
                <CoachPanel
                  session={session}
                  code={code}
                  explanation={explanation}
                  prediction={prediction}
                  prepare={prepare}
                />
                <details className="authored-hints">
                  <summary>Prefer a written hint?</summary>
                  <p>
                    These hints are authored, not AI-generated. Opening one
                    records assistance.
                  </p>
                  <button
                    disabled={busy || hintCount >= task.hints.length}
                    onClick={() => void authoredHint()}
                  >
                    Show next written hint
                  </button>
                  {task.hints.slice(0, hintCount).map((h) => (
                    <p className="hint" key={h}>
                      {h}
                    </p>
                  ))}
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() =>
                      void action(async () => {
                        await flush();
                        await persist(recordHelp(current.current, "solution"));
                        setCode(task.reference);
                        await persist(
                          editCode(current.current, task.reference),
                          true,
                        );
                        setMessage(
                          "Reference solution shown. This practice is recorded as assisted; try the independent challenge yourself.",
                        );
                      })
                    }
                  >
                    Reveal practice solution
                  </button>
                </details>
              </>
            )}
          </section>
        </div>
      )}
      <div className="session-reset">
        <button
          className="text-button"
          aria-expanded={resetConfirm}
          onClick={() => setResetConfirm((v) => !v)}
        >
          Reset this project
        </button>
        {resetConfirm && (
          <div className="notice">
            <p>
              This permanently removes this project’s local attempts. Download a
              backup in Settings first if needed.
            </p>
            <button
              className="danger"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await flush();
                  const fresh = await store.reset(
                    session.id,
                    session.generation,
                    current.current.version,
                  );
                  onSaved(fresh);
                })
              }
            >
              Confirm reset
            </button>
            <button onClick={() => setResetConfirm(false)}>Keep my work</button>
          </div>
        )}
      </div>
    </div>
  );
}
