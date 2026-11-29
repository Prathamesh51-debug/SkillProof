import { useEffect, useRef, useState } from "react";
import {
  configSchema,
  describeContext,
  makePayload,
  locateQuestionSource,
  readAssessment,
  readQuestion,
  readOutline,
  validateFiles,
  type Study,
  type TutorConfig,
  type SourceFile,
} from "./model";
import {
  assertStudyVersion,
  getCurrentStudy,
  listStudies,
  saveStudy,
  sessionTime,
} from "./storage";
import { cloudConfigured, firebaseConfigured } from "../ai/config";
import { approvePayload, type Grant } from "../ai/consent";
import { coachingFailure } from "../ai/failure";
import { download } from "../report";
import "./tutor.css";
import { ImportPicker } from "./ImportPicker";
import { TutorRecovery } from "./TutorRecovery";

const defaults: TutorConfig = {
  goal: "Help me understand the entire selected project, then test my understanding with new scenarios.",
  count: 15,
  difficulty: "adaptive",
  styles: "Explain the code, predict behavior, debug, and hypothetical twists",
};
type Operation = "question" | "assessment";
export function ProjectTutor() {
  const [files, setFiles] = useState<SourceFile[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [config, setConfig] = useState(defaults);
  const [name, setName] = useState("My project");
  const [studies, setStudies] = useState<Study[]>([]);
  const [study, setStudy] = useState<Study>();
  const [answer, setAnswer] = useState("");
  const [direction, setDirection] = useState("");
  const [outline, setOutline] = useState("");
  const [mode, setMode] = useState<"device" | "cloud">("device");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<{
    payload: string;
    operation: Operation;
  }>();
  const [grant, setGrant] = useState<Grant>();
  const [receipt, setReceipt] = useState("");
  const [importSummary, setImportSummary] = useState("");
  const controller = useRef<AbortController | undefined>(undefined);
  const epoch = useRef(0);
  const alive = useRef(true);
  const current = useRef<Study | undefined>(undefined);
  useEffect(() => {
    alive.current = true;
    void listStudies()
      .then((s) => {
        if (alive.current) setStudies(s);
      })
      .catch(() => setMessage("Could not read saved learning sessions."));
    return () => {
      alive.current = false;
      controller.current?.abort();
    };
  }, []);
  function invalidate() {
    epoch.current++;
    controller.current?.abort();
    setBusy(false);
    grant?.revoke();
    setGrant(undefined);
    setPreview(undefined);
    setReceipt("");
  }
  function tell(error: unknown) {
    if (alive.current)
      setMessage(
        error instanceof Error && !("code" in error)
          ? error.message
          : coachingFailure(error, mode),
      );
  }
  async function persist(
    next: Study,
    expected: number | undefined,
    recheck: () => void = () => {},
  ) {
    await saveStudy(next, expected, recheck);
    recheck();
    if (!alive.current) return;
    current.current = next;
    setStudy(next);
    setStudies(await listStudies());
  }
  function resume(s: Study) {
    invalidate();
    current.current = s;
    setStudy(s);
    setConfig(s.config);
    setName(s.name);
    setOutline(s.outline.join("\n"));
    setAnswer(s.turns.at(-1)?.answer ?? "");
    setMessage(
      "Resumed saved project snapshot. Import again to use changed source files.",
    );
  }
  function resetImport() {
    invalidate();
    setFiles([]);
    setSelected([]);
    setImportSummary("");
  }
  async function importFiles(candidates: File[], scanSummary: string) {
    invalidate();
    setBusy(true);
    setMessage("");
    const run = epoch.current;
    try {
      if (candidates.length > 100)
        throw new Error("Select at most 100 source files for this session.");
      if (
        candidates.some((f) => f.size > 160000) ||
        candidates.reduce((n, f) => n + f.size, 0) > 480000
      )
        throw new Error(
          "Import is too large. Choose a smaller source selection (40,000 characters per file, 120,000 total).",
        );
      const read = await Promise.all(
        candidates.map(async (f) => ({
          path: f.webkitRelativePath || f.name,
          text: await f.text(),
        })),
      );
      const valid = validateFiles(read);
      if (!alive.current || run !== epoch.current) return;
      setFiles(valid);
      setSelected(valid.map((f) => f.path));
      setImportSummary(
        `${valid.length} source files read. ${scanSummary} Review source for embedded secrets before selecting cloud.`,
      );
      current.current = undefined;
      setStudy(undefined);
      setAnswer("");
      setOutline("");
    } catch (error) {
      tell(error);
    } finally {
      if (run === epoch.current && alive.current) setBusy(false);
    }
  }
  async function create() {
    invalidate();
    setBusy(true);
    setMessage("");
    const run = epoch.current;
    const check = () => {
      if (!alive.current || epoch.current !== run)
        throw new Error("Session creation cancelled.");
    };
    try {
      const source =
        study?.files ??
        validateFiles(files.filter((f) => selected.includes(f.path)));
      const next: Study = {
        id: crypto.randomUUID(),
        version: 1,
        name: name.trim() || "My project",
        files: source,
        config: configSchema.parse(config),
        outline: [],
        turns: [],
        updatedAt: sessionTime(),
      };
      await persist(next, undefined, check);
      check();
      setAnswer("");
      setOutline("");
      setMessage(
        "Learning session saved. Generate a project-grounded first question.",
      );
    } catch (error) {
      if (run === epoch.current) tell(error);
    } finally {
      if (alive.current && run === epoch.current) setBusy(false);
    }
  }
  const latest = study?.turns.at(-1);
  const complete =
    !!study &&
    study.turns.length >= study.config.count &&
    !!latest &&
    (!!latest.assessment || latest.answer === "[Skipped]");
  function payloadFor(operation: Operation) {
    const s = current.current;
    if (!s) throw new Error("Create a session first.");
    return payloadForStudy(s, operation);
  }
  function payloadForStudy(s: Study, operation: Operation) {
    readOutline(outline);
    if (operation === "question" && s.turns.length >= s.config.count)
      throw new Error(
        "Question target reached. Start another session to continue.",
      );
    if (operation === "assessment" && (!latest || !answer.trim()))
      throw new Error("Write your answer before requesting feedback.");
    return makePayload(
      s.files,
      s.config,
      s.turns,
      operation,
      answer,
      mode,
      `Edited learning outline:\n${outline}\nNext question request:\n${direction}`,
    );
  }
  async function request(operation: Operation, approved?: Grant) {
    const s = current.current;
    if (!s) return;
    let requestEpoch = epoch.current;
    try {
      const payload = payloadFor(operation);
      if (mode === "cloud" && !approved) {
        invalidate();
        setPreview({ payload, operation });
        setMessage(
          "Review the exact files, history and answer below before approving this request.",
        );
        return;
      }
      if (mode === "cloud" && approved?.payload !== payload)
        throw new Error("The payload changed. Preview and approve again.");
      setBusy(true);
      setMessage("Preparing project tutoring…");
      const run = ++epoch.current;
      requestEpoch = run;
      const abort = new AbortController();
      controller.current = abort;
      const check = () => {
        abort.signal.throwIfAborted();
        if (
          !alive.current ||
          epoch.current !== run ||
          current.current?.version !== s.version ||
          current.current?.id !== s.id
        )
          throw new Error("This request became outdated.");
        approved?.recheck();
      };
      const { projectTutorRequest } = await import("../ai/firebase");
      check();
      const durableCheck = async () => {
        await assertStudyVersion(s.id, s.version);
        check();
      };
      await durableCheck();
      const result = await projectTutorRequest(
        payload,
        mode,
        abort.signal,
        check,
        durableCheck,
      );
      await durableCheck();
      const next = { ...s, version: s.version + 1, updatedAt: sessionTime() };
      if (operation === "question") {
        const question = readQuestion(result.raw, s.files, s.turns);
        const editedOutline = readOutline(outline);
        next.outline = editedOutline.length ? editedOutline : question.outline;
        next.turns = [
          ...s.turns,
          {
            question,
            answer: "",
            source: result.source,
            sourceStartUtf16: locateQuestionSource(question, payload),
          },
        ];
      } else {
        const assessment = readAssessment(result.raw);
        next.turns = s.turns.map((t, i) =>
          i === s.turns.length - 1
            ? { ...t, answer, assessment, assessmentSource: result.source }
            : t,
        );
      }
      check();
      await persist(next, s.version, check);
      if (!alive.current || epoch.current !== run) return;
      if (operation === "question") setAnswer("");
      setOutline(next.outline.join("\n"));
      setReceipt(`${result.source} · ${result.elapsedMs} ms`);
      setMessage(
        operation === "question"
          ? "Question checked against your selected source and saved."
          : "AI feedback saved. This is advisory; no code was executed.",
      );
      approved?.revoke();
      setGrant(undefined);
      setPreview(undefined);
      setBusy(false);
    } catch (error) {
      if (!alive.current || epoch.current !== requestEpoch) return;
      tell(error);
      if (alive.current) {
        setBusy(false);
        grant?.revoke();
        setGrant(undefined);
      }
    }
  }
  async function skip() {
    if (!study || !latest) return;
    invalidate();
    setBusy(true);
    const run = epoch.current;
    const check = () => {
      if (!alive.current || epoch.current !== run)
        throw new Error("Skip cancelled.");
    };
    try {
      const next = {
        ...study,
        version: study.version + 1,
        updatedAt: sessionTime(),
        turns: study.turns.map((t, i) =>
          i === study.turns.length - 1
            ? {
                ...t,
                answer: "[Skipped]",
                assessment: undefined,
                assessmentSource: undefined,
              }
            : t,
        ),
      };
      await persist(next, study.version, check);
      setAnswer("[Skipped]");
    } catch (error) {
      if (run === epoch.current) tell(error);
    } finally {
      if (alive.current && run === epoch.current) setBusy(false);
    }
  }
  async function exportCurrentStudy() {
    const snapshot = current.current;
    if (!snapshot) return;
    const run = epoch.current;
    try {
      const durable = await getCurrentStudy(snapshot.id);
      if (!durable || durable.version !== snapshot.version)
        throw new Error(
          "This learning session changed in another tab. Reload before exporting.",
        );
      if (
        !alive.current ||
        epoch.current !== run ||
        current.current !== snapshot
      )
        throw new Error("This export became outdated.");
      download(
        `${durable.name.replace(/[^a-z0-9_-]/gi, "_")}-learning-record.json`,
        JSON.stringify(durable, null, 2),
        "application/json",
      );
    } catch (error) {
      if (alive.current && epoch.current === run) tell(error);
    }
  }
  function contextDescription(operation: Operation) {
    try {
      if (!study) return "Create a session first.";
      return describeContext(payloadForStudy(study, operation));
    } catch (error) {
      return error instanceof Error ? error.message : "Context unavailable.";
    }
  }
  return (
    <section className="page project-tutor">
      <h1>Learn from your project</h1>
      <p>
        Choose your code, your topics and your pace. Questions adapt to your
        answers. Imported code is read as text and never executed.
      </p>
      {!study && (
        <section className="panel">
          <h2>1. Select source files</h2>
          <p>
            Python, TypeScript, JavaScript, Java, Go, Rust and other supported
            text files. Up to 100 files, 40,000 characters each and 120,000
            total. Selection is a snapshot, not live filesystem access.
          </p>
          <ImportPicker
            busy={busy}
            onImport={importFiles}
            onScan={resetImport}
          />
          <p role="status">{importSummary}</p>
          {files.length > 0 && (
            <details open>
              <summary>Included files — {selected.length} selected</summary>
              {files.map((f) => (
                <div key={f.path}>
                  <label>
                    <input
                      type="checkbox"
                      checked={selected.includes(f.path)}
                      disabled={busy}
                      onChange={(e) => {
                        invalidate();
                        setSelected((old) =>
                          e.target.checked
                            ? [...old, f.path]
                            : old.filter((p) => p !== f.path),
                        );
                      }}
                    />
                    {f.path} ({f.text.length} characters)
                  </label>
                  <details>
                    <summary>Inspect source</summary>
                    <pre>{f.text}</pre>
                  </details>
                </div>
              ))}
            </details>
          )}
        </section>
      )}
      <section className="panel">
        <h2>
          {study ? "Learning settings" : "2. Choose what you want to learn"}
        </h2>
        <label>
          Project name
          <input
            value={name}
            maxLength={150}
            disabled={busy}
            onChange={(e) => {
              invalidate();
              setName(e.target.value);
            }}
          />
        </label>
        <label>
          Learning goal
          <textarea
            value={config.goal}
            maxLength={2000}
            disabled={busy}
            onChange={(e) => {
              invalidate();
              setConfig({ ...config, goal: e.target.value });
            }}
          />
        </label>
        <p>
          Examples: “45 Python questions using this project”, “Explain my whole
          LangGraph workflow”, or “Focus on routing and ask unfamiliar
          scenarios”.
        </p>
        <label>
          Number of questions
          <input
            type="number"
            min={1}
            max={100}
            value={config.count}
            disabled={busy}
            onChange={(e) => {
              invalidate();
              setConfig({ ...config, count: Number(e.target.value) });
            }}
          />
        </label>
        <label>
          Difficulty
          <select
            value={config.difficulty}
            disabled={busy}
            onChange={(e) => {
              invalidate();
              setConfig({
                ...config,
                difficulty: e.target.value as TutorConfig["difficulty"],
              });
            }}
          >
            {["adaptive", "beginner", "intermediate", "advanced"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Question styles
          <input
            value={config.styles}
            maxLength={500}
            disabled={busy}
            onChange={(e) => {
              invalidate();
              setConfig({ ...config, styles: e.target.value });
            }}
          />
        </label>
        <button
          className="primary"
          disabled={busy || (!study && !selected.length)}
          onClick={() => void create()}
        >
          {study
            ? "Start another session with these settings"
            : "Create learning session"}
        </button>
        {study && (
          <p>
            Changes to these settings apply to a new session; the current record
            retains its original goal and history.
          </p>
        )}
      </section>
      {study && (
        <>
          <section className="panel">
            <h2>{study.name} · current session</h2>
            <p>Goal: {study.config.goal}</p>
            <p>
              {study.files.length} selected files ·{" "}
              {study.turns.filter((t) => t.assessment).length} answers reviewed
              · {study.turns.filter((t) => t.answer === "[Skipped]").length}{" "}
              skipped · target {study.config.count} questions
            </p>
            <label>
              AI mode
              <select
                disabled={busy}
                value={mode}
                onChange={(e) => {
                  invalidate();
                  setMode(e.target.value as "device" | "cloud");
                }}
              >
                <option value="device">Private device-only tutoring</option>
                <option value="cloud">
                  Cloud tutoring — approve each request
                </option>
              </select>
            </label>
            <p>
              {mode === "device"
                ? "Device requests are limited to 16,000 characters including source and history. No cloud fallback."
                : "Cloud requests are limited to 180,000 characters including source and history. Inspect for credentials and private information before approving."}
            </p>
            <label>
              Learning outline (editable)
              <textarea
                maxLength={3000}
                value={outline}
                disabled={busy}
                onChange={(e) => {
                  invalidate();
                  setOutline(e.target.value);
                }}
                placeholder="AI will propose topics with the first question. One topic per line."
              />
            </label>
            <label>
              Guide the next question
              <input
                maxLength={1000}
                value={direction}
                disabled={busy}
                onChange={(e) => {
                  invalidate();
                  setDirection(e.target.value);
                }}
                placeholder="Make it simpler, give an analogy, twist the routing condition…"
              />
            </label>
            {study.turns.length < study.config.count && (
              <p>Next question: {contextDescription("question")}</p>
            )}
            {latest && (
              <article>
                <h2>
                  Question {study.turns.length} of {study.config.count}
                </h2>
                <p>
                  {latest.question.topic} ·{" "}
                  {latest.question.hypothetical
                    ? "Hypothetical variation of your code"
                    : "About your selected code"}
                </p>
                <p>
                  Question mode:{" "}
                  {latest.source === "ON_DEVICE" ? "device only" : "cloud"}
                </p>
                <h3>{latest.question.question}</h3>
                <details open>
                  <summary>Source: {latest.question.sourcePath}</summary>
                  <pre>{latest.question.quote}</pre>
                </details>
                <label>
                  Your answer
                  <textarea
                    maxLength={5000}
                    disabled={busy}
                    value={answer}
                    onChange={(e) => {
                      invalidate();
                      setAnswer(e.target.value);
                    }}
                  />
                </label>
                {answer.trim() && (
                  <p>Answer review: {contextDescription("assessment")}</p>
                )}
                <p>
                  Draft answers are saved when reviewed or skipped; copy an
                  unfinished draft before leaving.
                </p>
                <button
                  disabled={
                    busy ||
                    !answer.trim() ||
                    !firebaseConfigured ||
                    (mode === "cloud" && !cloudConfigured)
                  }
                  onClick={() => void request("assessment")}
                >
                  Review my answer
                </button>
                {!latest.assessment && (
                  <button disabled={busy} onClick={() => void skip()}>
                    Skip this question
                  </button>
                )}
                {latest.assessment && answer === latest.answer && (
                  <aside className="notice">
                    <h3>AI assessment: {latest.assessment.assessment}</h3>
                    <p>
                      Assessment mode:{" "}
                      {latest.assessmentSource === "ON_DEVICE"
                        ? "device only"
                        : latest.assessmentSource === "IN_CLOUD"
                          ? "cloud"
                          : "not recorded in this older session"}
                    </p>
                    <p>{latest.assessment.feedback}</p>
                    <p>Suggested next focus: {latest.assessment.followUp}</p>
                  </aside>
                )}
              </article>
            )}
            {!complete && (
              <button
                className="primary"
                disabled={
                  busy ||
                  !firebaseConfigured ||
                  (mode === "cloud" && !cloudConfigured) ||
                  answer !== (latest?.answer ?? "") ||
                  !!(
                    latest &&
                    !latest.assessment &&
                    latest.answer !== "[Skipped]"
                  )
                }
                onClick={() => void request("question")}
              >
                {latest ? "Generate next question" : "Generate first question"}
              </button>
            )}
            {complete && (
              <p role="status">
                Question target reached. Review your recap or start a focused
                revision session with new settings.
              </p>
            )}
            {!firebaseConfigured && (
              <p>
                Configure Firebase in Settings to generate tutoring questions.
              </p>
            )}
            {busy && (
              <button
                onClick={() => {
                  invalidate();
                  setMessage("Cancelled. Pending results will be discarded.");
                }}
              >
                Cancel request
              </button>
            )}
            {preview && (
              <section className="notice">
                <h3>Exact cloud payload</h3>
                <p>
                  The source snippets and included history and answer below will
                  be sent to Firebase AI Logic. The fixed tutoring instruction
                  is in the application source.
                </p>
                <p>{describeContext(preview.payload)}</p>
                <pre className="tutor-payload">{preview.payload}</pre>
                {!grant ? (
                  <button
                    onClick={() =>
                      setGrant(
                        approvePayload(preview.payload, () =>
                          payloadFor(preview.operation),
                        ),
                      )
                    }
                  >
                    Approve this payload
                  </button>
                ) : (
                  <>
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => void request(preview.operation, grant)}
                    >
                      Send approved request
                    </button>
                    <button
                      onClick={() => {
                        invalidate();
                        setMessage("Approval revoked.");
                      }}
                    >
                      Revoke approval
                    </button>
                  </>
                )}
              </section>
            )}
            <p role="status">{receipt}</p>
          </section>
          <section className="panel">
            <h2>Session recap</h2>
            <p>
              Topic coverage and AI assessments describe this session, not
              verified mastery. No imported code was executed.
            </p>
            {study.turns.map((t, i) => (
              <details key={i}>
                <summary>
                  {i + 1}. {t.question.topic} ·{" "}
                  {t.assessment?.assessment ??
                    (t.answer === "[Skipped]" ? "skipped" : "awaiting answer")}
                </summary>
                <p>{t.question.question}</p>
                <p>
                  Question mode:{" "}
                  {t.source === "ON_DEVICE" ? "device only" : "cloud"}.{" "}
                  {t.assessment &&
                    `Assessment mode: ${t.assessmentSource === "ON_DEVICE" ? "device only" : t.assessmentSource === "IN_CLOUD" ? "cloud" : "not recorded in this older session"}.`}
                </p>
                <p>Your answer: {t.answer || "Not submitted"}</p>
                <p>{t.assessment?.feedback}</p>
              </details>
            ))}
            <button onClick={() => void exportCurrentStudy()}>
              Download private learning record
            </button>
          </section>
        </>
      )}
      <div className="notice" role="status">
        {message}
      </div>
      <section className="panel">
        <h2>Saved project sessions</h2>
        <TutorRecovery
          disabled={busy}
          onRestored={(restored) => {
            invalidate();
            current.current = undefined;
            setStudy(undefined);
            setStudies(restored);
            setFiles([]);
            setSelected([]);
            setImportSummary("");
            setAnswer("");
            setOutline("");
            setDirection("");
            setMessage(
              "Project tutor backup restored. Resume a saved session to continue.",
            );
          }}
        />
        {studies.map((s) => (
          <div key={s.id}>
            <button disabled={busy} onClick={() => resume(s)}>
              Resume {s.name} · {s.turns.length}/{s.config.count} questions
            </button>
          </div>
        ))}
        {study && (
          <button
            disabled={busy}
            onClick={() => {
              invalidate();
              current.current = undefined;
              setStudy(undefined);
              setFiles([]);
              setSelected([]);
              setImportSummary("");
            }}
          >
            Import a different project
          </button>
        )}
      </section>
    </section>
  );
}
