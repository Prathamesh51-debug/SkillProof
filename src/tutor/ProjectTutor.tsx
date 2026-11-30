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
import {
  lessonDirection,
  LessonWorkspace,
  LessonReader,
  teachingStageLabel,
} from "./LessonWorkspace";
import { MAX_SAVED_LESSONS, readLesson, type TeachingStage } from "./lessons";
import { SourceSelection } from "./SourceSelection";
import { PrismScene } from "./PrismScene";
import { TutorRecovery } from "./TutorRecovery";

const defaults: TutorConfig = {
  goal: "Help me understand what this code does, then let me practise with new examples.",
  count: 15,
  difficulty: "adaptive",
  styles: "Explain the code, predict behavior, debug, and hypothetical twists",
};
type Operation = "question" | "assessment" | "lesson";
type TutorView = "learn" | "practice" | "history";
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
  const [view, setView] = useState<TutorView>("learn");
  const [stage, setStage] = useState<TeachingStage>("overview");
  const [lessonFocus, setLessonFocus] = useState("");
  const [mode, setMode] = useState<"device" | "cloud">("device");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<{
    payload: string;
    operation: Operation;
  }>();
  const [grant, setGrant] = useState<Grant>();
  const [receipt, setReceipt] = useState<{
    operation: Operation;
    label: string;
  }>();
  const [importSummary, setImportSummary] = useState("");
  const controller = useRef<AbortController | undefined>(undefined);
  const epoch = useRef(0);
  const alive = useRef(true);
  const current = useRef<Study | undefined>(undefined);
  const sessionHeading = useRef<HTMLHeadingElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const sendButton = useRef<HTMLButtonElement>(null);
  const primaryPanel = useRef<HTMLElement>(null);
  const savedAnswer = study?.turns.at(-1)?.answer ?? "";
  const hasUnsavedAnswer = !!answer.trim() && answer !== savedAnswer;
  function confirmDiscardAnswer() {
    return (
      !hasUnsavedAnswer ||
      window.confirm(
        "Your answer has not been saved. Discard it and leave this question?",
      )
    );
  }
  useEffect(() => {
    if (!hasUnsavedAnswer) return;
    const beforeLeave = (event: Event) => {
      if (
        !window.confirm(
          "Your answer has not been saved. Discard it and leave this question?",
        )
      )
        event.preventDefault();
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("skillproof-before-leave", beforeLeave);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("skillproof-before-leave", beforeLeave);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [hasUnsavedAnswer]);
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
  useEffect(() => {
    if (study?.id) sessionHeading.current?.focus();
  }, [study?.id]);
  useEffect(() => {
    if (preview) previewHeading.current?.focus();
  }, [preview]);
  useEffect(() => {
    if (grant) sendButton.current?.focus();
  }, [grant]);
  useEffect(() => {
    if (receipt)
      primaryPanel.current
        ?.querySelector<HTMLElement>(
          `[data-tutor-result="${receipt.operation}"]`,
        )
        ?.focus();
  }, [receipt]);
  function invalidate() {
    epoch.current++;
    controller.current?.abort();
    setBusy(false);
    grant?.revoke();
    setGrant(undefined);
    setPreview(undefined);
    setReceipt(undefined);
    setMessage("");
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
    setStudies((previous) => [
      next,
      ...previous.filter((item) => item.id !== next.id),
    ]);
  }
  function resume(s: Study) {
    if (!confirmDiscardAnswer()) return;
    invalidate();
    current.current = s;
    setStudy(s);
    setConfig(s.config);
    setName(s.name);
    setOutline(s.outline.join("\n"));
    setAnswer(s.turns.at(-1)?.answer ?? "");
    setDirection("");
    setStage(s.lessons?.at(-1)?.stage ?? "overview");
    setLessonFocus("");
    setView(s.turns.length && !s.lessons?.length ? "practice" : "learn");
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
    if (!confirmDiscardAnswer()) return;
    invalidate();
    setBusy(true);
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
      setDirection("");
      setStage("overview");
      setLessonFocus("");
      setView("learn");
      setMessage("Learning session saved. Start with the project overview.");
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
  const canGenerate =
    !busy && firebaseConfigured && (mode !== "cloud" || cloudConfigured);
  const lessonLimitReached = (study?.lessons?.length ?? 0) >= MAX_SAVED_LESSONS;
  function switchView(next: TutorView) {
    if (next === view) return;
    invalidate();
    if (busy) setMessage("Pending request cancelled.");
    setView(next);
  }
  function switchStage(next: TeachingStage) {
    if (next === stage) return;
    invalidate();
    if (busy) setMessage("Pending request cancelled.");
    setLessonFocus("");
    setStage(next);
  }
  function payloadFor(operation: Operation) {
    const s = current.current;
    if (!s) throw new Error("Create a session first.");
    return payloadForStudy(s, operation);
  }
  function payloadForStudy(s: Study, operation: Operation) {
    if (operation === "lesson") {
      if ((s.lessons?.length ?? 0) >= MAX_SAVED_LESSONS)
        throw new Error(
          "Lesson limit reached. Start another session to continue.",
        );
      return makePayload(
        s.files,
        s.config,
        [],
        operation,
        "",
        mode,
        lessonDirection(stage, lessonFocus),
      );
    }
    readOutline(outline);
    if (operation === "question" && s.turns.length >= s.config.count)
      throw new Error(
        "Question target reached. Start another session to continue.",
      );
    if (operation === "assessment" && (!latest || !answer.trim()))
      throw new Error("Write your answer before requesting feedback.");
    const recentLesson =
      operation === "question" ? s.lessons?.at(-1) : undefined;
    const studyFocus = recentLesson
      ? `\nRecent lesson to reinforce when it fits the learner’s request: ${teachingStageLabel(recentLesson.stage)} — ${recentLesson.lesson.title}`
      : "";
    return makePayload(
      s.files,
      s.config,
      s.turns,
      operation,
      answer,
      mode,
      `Edited learning outline:\n${outline}${studyFocus}\nLearner’s next question request takes priority:\n${direction}`,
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
        setMessage("Review the exact cloud request before approving it.");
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
      } else if (operation === "assessment") {
        const assessment = readAssessment(result.raw);
        next.turns = s.turns.map((t, i) =>
          i === s.turns.length - 1
            ? { ...t, answer, assessment, assessmentSource: result.source }
            : t,
        );
      } else {
        const lesson = readLesson(result.raw, s.files, payload);
        next.lessons = [
          ...(s.lessons ?? []),
          {
            stage,
            lesson,
            source: result.source,
            contextSummary: describeContext(payload),
          },
        ];
      }
      check();
      await persist(next, s.version, check);
      if (!alive.current || epoch.current !== run) return;
      if (operation === "question") {
        setAnswer("");
        setOutline(next.outline.join("\n"));
      }
      setReceipt({
        operation,
        label: `${result.source} · ${result.elapsedMs} ms`,
      });
      setMessage(
        operation === "question"
          ? "Question checked against your selected source and saved."
          : operation === "lesson"
            ? "Lesson citations checked and lesson saved."
            : "Advisory AI feedback saved.",
      );
      approved?.revoke();
      setGrant(undefined);
      setPreview(undefined);
      setBusy(false);
    } catch (error) {
      if (!alive.current || epoch.current !== requestEpoch) return;
      tell(error);
      if (alive.current) {
        primaryPanel.current?.focus({ preventScroll: true });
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
      if (alive.current && run === epoch.current) setAnswer("[Skipped]");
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
  const sessionSettings = (
    <>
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
      <details>
        <summary>Question preferences</summary>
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
            {["adaptive", "beginner", "intermediate", "advanced"].map(
              (value) => (
                <option key={value}>{value}</option>
              ),
            )}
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
      </details>
      {study && (
        <p>Start a new session with these settings and the same source.</p>
      )}
      <button
        className="primary"
        disabled={busy || (!study && !selected.length)}
        onClick={() => void create()}
      >
        {study
          ? "Start another session with these settings"
          : "Create learning session"}
      </button>
    </>
  );
  const backupTools = (
    <details className="panel tutor-backup-tools">
      <summary>Backup and export</summary>
      {study && (
        <button onClick={() => void exportCurrentStudy()}>
          Download private learning record
        </button>
      )}
      <TutorRecovery
        disabled={busy}
        beforeRestore={confirmDiscardAnswer}
        onRestored={(restored) => {
          resetImport();
          current.current = undefined;
          setStudy(undefined);
          setStudies(restored);
          setAnswer("");
          setOutline("");
          setDirection("");
          setLessonFocus("");
          setMessage(
            "Project tutor backup restored. Resume a saved session to continue.",
          );
        }}
      />
    </details>
  );
  const sessionHistory = study && (
    <>
      <h3>Session history</h3>
      <p>Learning goal: {study.config.goal}</p>
      <p>
        {study.files.length} selected files ·{" "}
        {study.turns.filter((turn) => turn.assessment).length} answers reviewed
        · {study.turns.filter((turn) => turn.answer === "[Skipped]").length}{" "}
        skipped · target {study.config.count} questions
      </p>
      <p>
        AI feedback is advisory. Practice records show your activity during this
        session.
      </p>
      {study.lessons?.map((saved, index) => (
        <details key={index}>
          <summary>
            {teachingStageLabel(saved.stage)} · {saved.lesson.title}
          </summary>
          <LessonReader saved={saved} files={study.files} />
        </details>
      ))}
      {study.turns.map((turn, index) => (
        <details key={index}>
          <summary>
            {index + 1}. {turn.question.topic} ·{" "}
            {turn.assessment?.assessment ??
              (turn.answer === "[Skipped]" ? "skipped" : "awaiting answer")}
          </summary>
          <p>{turn.question.question}</p>
          <p>
            Question mode:{" "}
            {turn.source === "ON_DEVICE" ? "device only" : "cloud"}
          </p>
          {turn.assessment && (
            <p>
              Assessment mode:{" "}
              {turn.assessmentSource === "ON_DEVICE"
                ? "device only"
                : turn.assessmentSource === "IN_CLOUD"
                  ? "cloud"
                  : "not recorded in this older session"}
            </p>
          )}
          <p>Your answer: {turn.answer || "Not submitted"}</p>
          {turn.assessment && <p>{turn.assessment.feedback}</p>}
        </details>
      ))}

      {!study.lessons?.length && !study.turns.length && (
        <p>Your saved lessons and questions will appear here.</p>
      )}
    </>
  );
  const sessionTools = study && (
    <details className="panel tutor-session-settings">
      <summary>Session settings</summary>
      <p>
        {mode === "device"
          ? "Device context limit: 16,000 characters."
          : "Cloud context limit: 180,000 characters."}
      </p>
      {view === "practice" && (
        <details className="panel">
          <summary>Practice settings</summary>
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
              placeholder="The first question suggests topics. You can write one topic per line."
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
              placeholder="Start simpler or ask about a different condition"
            />
          </label>
          {study.turns.length < study.config.count && (
            <p>{contextDescription("question")}</p>
          )}
        </details>
      )}
      <details className="panel">
        <summary>Learning settings</summary>
        {sessionSettings}
      </details>
    </details>
  );
  const savedSessions = (
    <details className="panel" open={!study && studies.length > 0}>
      <summary>Saved project sessions</summary>
      {studies.map((s) => (
        <div key={s.id}>
          <button disabled={busy} onClick={() => resume(s)}>
            Resume {s.name} · {s.turns.length}/{s.config.count} questions
          </button>
        </div>
      ))}
    </details>
  );
  return (
    <section className="page project-tutor">
      <header className={`tutor-intro${study ? " tutor-intro-active" : ""}`}>
        {!study && <PrismScene />}
        <div className="tutor-intro-copy">
          <h1>Find a path through unfamiliar code.</h1>
          {!study && (
            <p>
              Understand how your project works, then practise explaining it in
              your own words.
            </p>
          )}
        </div>
      </header>
      {!study ? (
        <>
          <div className="tutor-steps">
            <section className="panel">
              <h2>Choose a project</h2>
              <p>Explore a small example or bring your own code.</p>
              <ImportPicker
                busy={busy}
                onImport={importFiles}
                onScan={resetImport}
              />
              {importSummary && <p role="status">{importSummary}</p>}
              {files.length > 0 && (
                <SourceSelection
                  files={files}
                  selected={selected}
                  busy={busy}
                  onToggle={(path, checked) => {
                    invalidate();
                    setSelected((previous) =>
                      checked
                        ? [...previous, path]
                        : previous.filter((item) => item !== path),
                    );
                  }}
                />
              )}
            </section>
            <section className="panel">
              <h2>Choose what you want to learn</h2>
              {sessionSettings}
              {message && (
                <p className="notice" role="status">
                  {message}
                </p>
              )}
            </section>
          </div>
          {savedSessions}
          {backupTools}
        </>
      ) : (
        <>
          <h2 ref={sessionHeading} tabIndex={-1}>
            {study.name} · current session
          </h2>
          {study && (
            <button
              disabled={busy}
              onClick={() => {
                if (!confirmDiscardAnswer()) return;
                resetImport();
                current.current = undefined;
                setStudy(undefined);
                setAnswer("");
              }}
            >
              Import a different project
            </button>
          )}
          <fieldset className="tutor-mode" aria-label="AI mode">
            <legend>AI mode</legend>
            <div className="tutor-mode-options">
              <label>
                <input
                  type="radio"
                  name="tutor-mode"
                  value="device"
                  checked={mode === "device"}
                  disabled={busy}
                  onChange={() => {
                    invalidate();
                    setMode("device");
                  }}
                />
                On this device
              </label>
              <label>
                <input
                  type="radio"
                  name="tutor-mode"
                  value="cloud"
                  checked={mode === "cloud"}
                  disabled={busy}
                  onChange={() => {
                    invalidate();
                    setMode("cloud");
                  }}
                />
                Cloud with approval
              </label>
            </div>
            <p>
              {mode === "device"
                ? "AI requests run locally in your browser."
                : "Review each request before sending."}
            </p>
          </fieldset>
          <div
            className="tutor-tabs"
            role="group"
            aria-label="Learning session"
          >
            <button
              aria-pressed={view === "learn"}
              onClick={() => switchView("learn")}
            >
              Learn
            </button>
            <button
              aria-pressed={view === "practice"}
              onClick={() => switchView("practice")}
            >
              Practice
            </button>
            <button
              aria-pressed={view === "history"}
              onClick={() => switchView("history")}
            >
              History
            </button>
          </div>
          <div className="tutor-layout">
            <section
              className="panel tutor-primary"
              ref={primaryPanel}
              tabIndex={-1}
              aria-label={
                view === "history"
                  ? "Session history"
                  : view === "learn"
                    ? "Guided lesson"
                    : "Project practice"
              }
            >
              {view === "history" ? (
                sessionHistory
              ) : view === "learn" ? (
                <>
                  <LessonWorkspace
                    key={study.id}
                    stage={stage}
                    lessons={study.lessons ?? []}
                    files={study.files}
                    busy={busy}
                    canGenerate={canGenerate && !lessonLimitReached}
                    focus={lessonFocus}
                    onStage={switchStage}
                    onFocus={(focus) => {
                      invalidate();
                      setLessonFocus(focus);
                    }}
                    onGenerate={() => void request("lesson")}
                  />
                  {lessonLimitReached && (
                    <p>
                      Lesson limit reached. Open Learning settings to start
                      another session.
                    </p>
                  )}
                </>
              ) : (
                <>
                  {latest ? (
                    <article>
                      <p>
                        Question {study.turns.length} of {study.config.count}
                      </p>
                      <p>
                        {latest.question.topic} ·{" "}
                        {latest.question.hypothetical
                          ? "Hypothetical variation of your code"
                          : "About your selected code"}
                      </p>
                      <p>
                        Question mode:{" "}
                        {latest.source === "ON_DEVICE"
                          ? "device only"
                          : "cloud"}
                      </p>
                      <h3 data-tutor-result="question" tabIndex={-1}>
                        {latest.question.question}
                      </h3>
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
                      <p>Review or skip to save your answer.</p>
                      {answer.trim() && (
                        <details>
                          <summary>Answer review context</summary>
                          <p>{contextDescription("assessment")}</p>
                        </details>
                      )}
                      <button
                        disabled={!canGenerate || !answer.trim()}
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
                          <h4 data-tutor-result="assessment" tabIndex={-1}>
                            AI assessment: {latest.assessment.assessment}
                          </h4>
                          <p>
                            Assessment mode:{" "}
                            {latest.assessmentSource === "ON_DEVICE"
                              ? "device only"
                              : latest.assessmentSource === "IN_CLOUD"
                                ? "cloud"
                                : "not recorded in this older session"}
                          </p>
                          <p>{latest.assessment.feedback}</p>
                          <p>
                            Suggested next focus: {latest.assessment.followUp}
                          </p>
                        </aside>
                      )}
                    </article>
                  ) : (
                    <p>
                      Try a question about your code and answer in your own
                      words.
                    </p>
                  )}
                  {!complete ? (
                    <button
                      className="primary"
                      disabled={
                        !canGenerate ||
                        answer !== (latest?.answer ?? "") ||
                        !!(
                          latest &&
                          !latest.assessment &&
                          latest.answer !== "[Skipped]"
                        )
                      }
                      onClick={() => void request("question")}
                    >
                      {latest
                        ? "Generate next question"
                        : "Generate first question"}
                    </button>
                  ) : (
                    <p role="status">
                      Question target reached. Review your recap or start
                      another session in Learning settings.
                    </p>
                  )}
                </>
              )}
              {!firebaseConfigured ? (
                <p>
                  Configure Firebase in Settings to generate lessons and
                  questions.
                </p>
              ) : mode === "cloud" && !cloudConfigured ? (
                <p>
                  Configure cloud tutoring in Settings or choose device-only
                  tutoring.
                </p>
              ) : null}
              {preview && (
                <section className="notice">
                  <h3 ref={previewHeading} tabIndex={-1}>
                    Exact cloud payload
                  </h3>
                  <p>
                    Firebase AI Logic will receive the contents below after you
                    approve and send. The app also supplies its fixed tutoring
                    instruction.
                  </p>
                  <p>{describeContext(preview.payload)}</p>
                  <pre
                    className="tutor-payload"
                    tabIndex={0}
                    aria-label="Exact cloud request text"
                  >
                    {preview.payload}
                  </pre>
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
                        ref={sendButton}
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
                          primaryPanel.current?.focus();
                        }}
                      >
                        Revoke approval
                      </button>
                    </>
                  )}
                </section>
              )}
              {busy && (
                <button
                  onClick={() => {
                    invalidate();
                    setMessage("Cancelled. Pending results will be discarded.");
                    primaryPanel.current?.focus();
                  }}
                >
                  Cancel request
                </button>
              )}
              <div aria-live="polite">
                {message && <p className="notice">{message}</p>}
                {receipt && <p>{receipt.label}</p>}
              </div>
            </section>
          </div>
          {sessionTools}
          {backupTools}
        </>
      )}
    </section>
  );
}
