import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CoachingProps } from "../Workspace";
import { store } from "../store";
import {
  approvePayload,
  payloadFor,
  type Coaching,
  type Grant,
} from "./consent";
import {
  cloudConfigured,
  cloudHint,
  deviceHint,
  firebaseConfigured,
} from "./firebase";

export function CoachPanel({
  session,
  code,
  explanation,
  prediction,
  prepare,
}: CoachingProps) {
  const payload = payloadFor(session, { code, explanation, prediction });
  const livePayload = useRef(payload);
  const localRun = useRef<AbortController | undefined>(undefined);
  const [preview, setPreview] = useState(false);
  const [consent, setConsent] = useState<Grant | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState<
    | {
        output: Coaching;
        source: string;
        elapsedMs: number;
        payload: string;
        signal: AbortSignal;
        version: number;
      }
    | undefined
  >(undefined);
  const active = useRef(true);
  useLayoutEffect(() => {
    livePayload.current = payload;
    return () => {
      localRun.current?.abort();
    };
  }, [payload]);
  useEffect(() => {
    if (consent && consent.payload !== payload) consent.revoke();
    return () => consent?.revoke();
  }, [consent, payload]);
  useEffect(
    () => () => {
      active.current = false;
      localRun.current?.abort();
    },
    [],
  );
  async function durableCheck(
    expected: string,
    generation: string,
    version: number,
  ) {
    const stored = (await store.list()).find((s) => s.id === session.id);
    if (
      !stored ||
      stored.generation !== generation ||
      stored.version !== version ||
      stored.stage !== "practice" ||
      payloadFor(stored) !== expected
    )
      throw new Error(
        "This session changed in another tab. Review the current work before coaching.",
      );
  }
  function revoke() {
    consent?.revoke();
    setConsent(undefined);
    setReceipt(undefined);
    setMessage("Approval revoked. Any pending response will be discarded.");
  }
  async function device() {
    if (busy) return;
    setBusy(true);
    setReceipt(undefined);
    setMessage("Preparing device-only coaching…");
    const controller = new AbortController();
    localRun.current = controller;
    try {
      const current = await prepare("device");
      const exact = payloadFor(current);
      controller.signal.throwIfAborted();
      if (!active.current) return;
      if (exact !== livePayload.current)
        throw new Error("Your draft changed. Save and request a new hint.");
      await durableCheck(exact, current.generation, current.version);
      controller.signal.throwIfAborted();
      if (!active.current) return;
      const result = await deviceHint(exact, controller.signal, (n) => {
        if (active.current)
          setMessage(`Preparing the device model… ${Math.round(n * 100)}%`);
      });
      await durableCheck(exact, current.generation, current.version);
      if (
        !active.current ||
        livePayload.current !== exact ||
        controller.signal.aborted
      )
        return;
      setReceipt({
        ...result,
        payload: exact,
        signal: controller.signal,
        version: current.version,
      });
      setMessage(
        "Device hint received. Check the reasoning against your code.",
      );
    } catch {
      if (active.current)
        setMessage(
          "Device coaching did not return a current, valid hint. Check Settings and model availability, then retry. No cloud fallback was used.",
        );
    } finally {
      if (active.current) setBusy(false);
    }
  }
  async function cloud() {
    if (
      busy ||
      !consent ||
      consent.payload !== payload ||
      consent.signal.aborted
    )
      return;
    setBusy(true);
    setReceipt(undefined);
    setMessage("Requesting approved cloud coaching…");
    try {
      const current = await prepare("cloud");
      consent.recheck();
      const result = await cloudHint(consent, () =>
        durableCheck(consent.payload, current.generation, current.version),
      );
      if (!active.current) return;
      setReceipt({
        ...result,
        payload: consent.payload,
        signal: consent.signal,
        version: current.version,
      });
      setMessage(
        "Cloud hint received. Treat it as coaching, not a correctness verdict.",
      );
    } catch {
      if (active.current)
        setMessage(
          "Cloud coaching failed, was revoked, or became outdated. Check App Check registration and connectivity, then review and approve again.",
        );
    } finally {
      if (active.current) setBusy(false);
    }
  }
  const approved = consent?.payload === payload && !consent.signal.aborted;
  const currentReceipt =
    receipt?.payload === payload &&
    receipt.version === session.version &&
    !receipt.signal.aborted
      ? receipt
      : undefined;
  return (
    <section className="coach-panel" aria-labelledby="coach-heading">
      <h3 id="coach-heading">A nudge, not the answer</h3>
      <p>
        Ask a focused question about your current code. Coaching is advisory and
        records practice assistance.
      </p>
      <div className="actions">
        <button
          disabled={busy || !firebaseConfigured}
          onClick={() => void device()}
        >
          Get a device hint
        </button>
        <button
          disabled={!cloudConfigured}
          aria-expanded={preview}
          onClick={() => setPreview((v) => !v)}
        >
          Review cloud payload
        </button>
      </div>
      {!firebaseConfigured && (
        <p>
          Optional AI coaching needs Firebase setup in{" "}
          <a href="#/settings">Settings</a>. Written hints and all coding
          challenges are available now.
        </p>
      )}
      {preview && (
        <div className="cloud-preview">
          <h4>Exact cloud payload</h4>
          <p>
            Only this JSON is sent as user content, alongside the app’s fixed
            coaching instruction. Edits invalidate approval.
          </p>
          <pre aria-label="Exact cloud payload">{payload}</pre>
          <div className="actions">
            {approved ? (
              <button onClick={revoke}>Revoke approval</button>
            ) : (
              <button
                disabled={busy}
                onClick={() => {
                  consent?.revoke();
                  setConsent(
                    approvePayload(payload, () => livePayload.current),
                  );
                  setMessage("Approved this exact payload. Nothing sent yet.");
                }}
              >
                Approve this payload
              </button>
            )}
            <button
              className="primary"
              disabled={busy || !approved}
              onClick={() => void cloud()}
            >
              Get cloud coaching
            </button>
          </div>
        </div>
      )}
      {busy && (
        <button
          className="text-button"
          onClick={() => {
            localRun.current?.abort();
            revoke();
          }}
        >
          Cancel coaching
        </button>
      )}
      <p role="status">{message}</p>
      {currentReceipt && (
        <div className="coach-answer">
          <p>{currentReceipt.output.observation}</p>
          <p>{currentReceipt.output.hint}</p>
          <p className="coach-question">{currentReceipt.output.question}</p>
          <p className="subtle">
            Firebase reported {currentReceipt.source} ·{" "}
            {Math.round(currentReceipt.elapsedMs)} ms ·{" "}
            {currentReceipt.output.focus}
          </p>
        </div>
      )}
    </section>
  );
}
