import { useEffect, useState } from "react";
import { projects } from "./curriculum";
import { newSession, retentionDue, type Session } from "./domain";
import { store } from "./store";
import { download, learningReport } from "./report";
import { Workspace } from "./Workspace";
import { Configuration } from "./ai/Configuration";
import { ProjectTutor } from "./tutor/ProjectTutor";
import { ThemeToggle } from "./ThemeToggle";

function useRoute() {
  const [route, setRoute] = useState(location.hash.slice(2) || "tutor");
  useEffect(() => {
    const fn = () => {
      const next = location.hash.slice(2) || "tutor";
      if (next === route) return;
      if (
        !window.dispatchEvent(
          new Event("skillproof-before-leave", { cancelable: true }),
        )
      ) {
        history.replaceState(history.state, "", `#/${route}`);
        return;
      }
      setRoute(next);
    };
    window.addEventListener("hashchange", fn);
    return () => window.removeEventListener("hashchange", fn);
  }, [route]);
  return route;
}
export function App() {
  const route = useRoute();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [online, setOnline] = useState(navigator.onLine);
  const [offlineReady, setOfflineReady] = useState(false);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true;
    store
      .list()
      .then((data) => {
        if (active) {
          setSessions(data);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active)
          setError(
            "Could not read local sessions. Allow browser storage and reload.",
          );
      });
    const unsubscribe = store.subscribe(() => {
      void store
        .list()
        .then((data) => {
          if (active) setSessions(data);
        })
        .catch(() => {
          if (active)
            setError(
              "A session changed in another tab. Reload to read its saved state.",
            );
        });
    });
    const status = () => setOnline(navigator.onLine);
    window.addEventListener("online", status);
    window.addEventListener("offline", status);
    if (import.meta.env.PROD && "serviceWorker" in navigator)
      navigator.serviceWorker
        .register("./service-worker.js")
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          if (active) setOfflineReady(true);
        })
        .catch(() => {});
    return () => {
      active = false;
      unsubscribe();
      window.removeEventListener("online", status);
      window.removeEventListener("offline", status);
    };
  }, []);
  const update = (next: Session) =>
    setSessions((old) => [...old.filter((s) => s.id !== next.id), next]);
  async function start(id: string) {
    setPending(true);
    setError("");
    try {
      const latest = await store.list();
      setSessions(latest);
      if (!latest.some((s) => s.id === id)) {
        const s = newSession(id);
        await store.save(s, undefined);
        update(s);
      }
      window.location.assign(`#/project/${id}`);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not start this project.",
      );
    } finally {
      setPending(false);
    }
  }
  const projectId = route.startsWith("project/") ? route.slice(8) : undefined;
  const session = sessions.find((s) => s.id === projectId);
  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
      >
        Skip to main content
      </a>
      <header className="header">
        <a className="brand" href="#/tutor" aria-label="SkillProof home">
          <span className="brand-icon" aria-hidden="true">
            ⌁
          </span>
          SkillProof
        </a>
        <nav aria-label="Main navigation">
          <a
            href="#/tutor"
            aria-current={route === "tutor" ? "page" : undefined}
          >
            Learn my code
          </a>
          <a
            href="#/projects"
            aria-current={route === "projects" ? "page" : undefined}
          >
            Practice projects
          </a>
          <a
            href="#/progress"
            aria-current={route === "progress" ? "page" : undefined}
          >
            Progress
          </a>
          <a
            href="#/settings"
            aria-current={route === "settings" ? "page" : undefined}
          >
            Settings
          </a>
        </nav>
        <span className="connection">
          <span className={online ? "dot" : "dot muted-dot"} />
          {online
            ? offlineReady
              ? "Saved here · offline ready"
              : "Saved on this device"
            : "Offline · keep practising"}
        </span>
        <ThemeToggle />
      </header>
      <main id="main" tabIndex={-1}>
        {error && (
          <div className="notice error" role="alert">
            {error}
          </div>
        )}
        {!loaded ? (
          <p className="loading">Opening your local workspace…</p>
        ) : route === "tutor" ? (
          <ProjectTutor />
        ) : projectId && session ? (
          <Workspace
            key={`${session.id}-${session.generation}-${session.stage}`}
            session={session}
            onSaved={update}
          />
        ) : route === "progress" ? (
          <Progress sessions={sessions} onStart={start} />
        ) : route === "settings" ? (
          <Settings onRestored={setSessions} />
        ) : projectId ? (
          <section className="page">
            <h1>Start this project first</h1>
            <button onClick={() => void start(projectId)}>Open project</button>
          </section>
        ) : (
          <>
            <section className="library-intro">
              <div>
                <p className="intro-kicker">Your next step after “it works”</p>
                <h1>
                  Make the
                  <br />
                  skill yours<span className="title-period">.</span>
                </h1>
                <p className="lead">
                  Explain the code. Make a change. Prove to yourself that you
                  can do it again.
                </p>
                <p className="subtle">
                  Import your own project for adaptive tutoring, or practise
                  with the three guided JavaScript exercises. Your work stays on
                  this device unless you approve a cloud request.
                </p>
                <a className="back-link" href="#/tutor">
                  Learn from your own project →
                </a>
              </div>
              <div className="learning-map" aria-label="Learning sequence">
                <div className="bracket">&#123;</div>
                <ol>
                  <li>
                    <b>Understand</b>
                    <span>Explain & predict</span>
                  </li>
                  <li>
                    <b>Practise</b>
                    <span>Make the checks pass</span>
                  </li>
                  <li>
                    <b>Do it independently</b>
                    <span>A new challenge, then a later retest</span>
                  </li>
                </ol>
                <div className="bracket">&#125;</div>
              </div>
            </section>
            <section
              className="project-library"
              aria-labelledby="projects-heading"
            >
              <div className="section-heading">
                <h2 id="projects-heading">Choose a project</h2>
                <span>No setup. Start with the code.</span>
              </div>
              <div className="project-grid">
                {projects.map((p, i) => {
                  const s = sessions.find((s) => s.id === p.id);
                  return (
                    <article className={`project-tile tile-${i}`} key={p.id}>
                      <div className="tile-illustration" aria-hidden="true">
                        {i === 0 ? (
                          <>
                            <span className="cart-shape">▱</span>
                            <span className="small-code">qty × price</span>
                          </>
                        ) : i === 1 ? (
                          <>
                            <span className="timeline-block" />
                            <span className="timeline-block second" />
                            <span className="small-code">start &lt; end</span>
                          </>
                        ) : (
                          <>
                            <span className="bar b1" />
                            <span className="bar b2" />
                            <span className="bar b3" />
                            <span className="small-code">filter → sum</span>
                          </>
                        )}
                      </div>
                      <div className="tile-body">
                        <p className="tile-category">
                          {p.category} <span>{p.minutes}</span>
                        </p>
                        <h3>{p.title}</h3>
                        <p>{p.description}</p>
                        <div className="tile-bottom">
                          <span className="pill">
                            {s ? stageLabel(s) : "Ready when you are"}
                          </span>
                          <button
                            className="primary"
                            disabled={pending}
                            aria-label={`${s ? "Continue" : "Start"} ${p.title}`}
                            onClick={() => void start(p.id)}
                          >
                            {s ? "Continue project" : "Start project"}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
            <section className="promise">
              <h2>
                Check behavior.
                <br />
                Build understanding.
              </h2>
              <p>
                Authored tests check your code. Optional AI coaching helps you
                think through a mistake. Independent challenges have coaching
                switched off, so you can see what stuck.
              </p>
              <a href="#/settings">See how your data is handled</a>
            </section>
          </>
        )}
      </main>
      <footer>
        <span>SkillProof</span>
        <p>A practice record, not a proficiency certificate.</p>
        <a href="#/settings">Privacy & setup</a>
      </footer>
    </>
  );
}
function stageLabel(s: Session) {
  return {
    practice: "Practice in progress",
    transfer: "Independent challenge",
    waiting: "Retention check scheduled",
    retention: "Retention check",
    complete: "Learning loop complete",
  }[s.stage];
}
function Progress({
  sessions,
  onStart,
}: {
  sessions: Session[];
  onStart: (id: string) => Promise<void>;
}) {
  return (
    <section className="page">
      <div className="page-heading">
        <div>
          <p className="intro-kicker">Your local learning record</p>
          <h1>What you demonstrated</h1>
          <p>
            Results describe these tasks. Explanations and external assistance
            are not independently verified.
          </p>
        </div>
        <button
          disabled={!sessions.length}
          onClick={() =>
            void store
              .list()
              .then((s) =>
                download(
                  "skillproof-learning-report.md",
                  learningReport(s),
                  "text/markdown",
                ),
              )
          }
        >
          Download learning report
        </button>
      </div>
      {!sessions.length && (
        <div className="empty">
          <h2>Your first attempt starts here.</h2>
          <p>Choose a project and run its checks to begin your record.</p>
          <a className="button primary" href="#/projects">
            Choose a project
          </a>
        </div>
      )}
      {sessions.map((s) => {
        const transfer = s.runs.findLast(
          (r) => r.stage === "transfer" && r.results.every((c) => c.passed),
        );
        const retention = s.runs.findLast(
          (r) => r.stage === "retention" && r.results.every((c) => c.passed),
        );
        return (
          <article className="progress-project" key={s.id}>
            <div>
              <h2>{projects.find((p) => p.id === s.id)!.title}</h2>
              <p>{stageLabel(s)}</p>
              <button onClick={() => void onStart(s.id)}>
                Continue project
              </button>
            </div>
            <dl className="progress-facts">
              <div>
                <dt>Practice assistance</dt>
                <dd>{s.help.length} help events</dd>
              </div>
              <div>
                <dt>Transfer</dt>
                <dd>
                  {transfer
                    ? "Independent challenge passed"
                    : "Not demonstrated yet"}
                </dd>
              </div>
              <div>
                <dt>Retention</dt>
                <dd>
                  {retention
                    ? "Delayed challenge passed"
                    : retentionDue(s)
                      ? `Opens ${new Date(retentionDue(s)!).toLocaleString()}`
                      : "Not scheduled yet"}
                </dd>
              </div>
            </dl>
            <details>
              <summary>Attempt history ({s.runs.length})</summary>
              <ul className="history">
                {s.runs.map((r) => (
                  <li key={r.id}>
                    <b>
                      {r.stage} · revision {r.revision}
                    </b>
                    <span>
                      {r.results.filter((c) => c.passed).length}/
                      {r.results.length} checks ·{" "}
                      {new Date(r.at).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </article>
        );
      })}
    </section>
  );
}
function Settings({ onRestored }: { onRestored: (s: Session[]) => void }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  return (
    <section className="page settings">
      <p className="intro-kicker">You control your work</p>
      <h1>Privacy & setup</h1>
      <section className="panel">
        <h2>Local by default</h2>
        <p>
          Code, explanations and attempt history are saved in this browser’s
          IndexedDB. They are not synced to a server. Clearing browser storage
          removes them; download the relevant backup to keep them. Authored
          exercises and project tutor sessions have separate backups.
        </p>
        <p>
          Device hints use Firebase’s device-only mode. Cloud coaching is
          optional: you review and approve the exact payload before sending it
          to Gemini. Independent challenges disable all in-app hints.
        </p>
        <p>
          JavaScript executes in a disposable sandbox with network blocked and a
          time limit. The test cases are part of this client app and are not a
          secure examination system.
        </p>
      </section>
      <Configuration />
      <section className="panel">
        <h2>Authored exercise backup & restore</h2>
        <p>
          These backups include code and explanations from the authored
          exercises. Keep these files private. Restoring replaces authored
          exercise sessions in this browser.
        </p>
        <p>
          For imported project learning sessions, use{" "}
          <a href="#/tutor">project tutor backup & restore</a>.
        </p>
        <div className="actions">
          <button
            disabled={busy}
            onClick={() =>
              void store
                .list()
                .then((s) =>
                  download(
                    "skillproof-backup.json",
                    JSON.stringify({ version: 1, sessions: s }, null, 2),
                    "application/json",
                  ),
                )
                .catch(() => setMessage("Could not read sessions."))
            }
          >
            Download backup
          </button>
          <button onClick={() => setConfirm((v) => !v)} aria-expanded={confirm}>
            Restore backup
          </button>
        </div>
        {confirm && (
          <div className="notice">
            <label htmlFor="restore">
              Choose a SkillProof JSON backup to replace authored exercise
              sessions
            </label>
            <input
              id="restore"
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setBusy(true);
                try {
                  if (file.size > 32_000_000)
                    throw new Error("Backup must be at most 32 MB.");
                  await store.restore(await file.text());
                  onRestored(await store.list());
                  setMessage(
                    "Backup restored. Cloud approvals were not imported.",
                  );
                  setConfirm(false);
                } catch {
                  setMessage(
                    "Could not restore this backup. Choose a valid SkillProof backup under 32 MB; existing sessions were preserved.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            />
          </div>
        )}
        <p role="status">{message}</p>
      </section>
    </section>
  );
}
