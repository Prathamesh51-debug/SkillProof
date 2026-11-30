import { useId, useRef, useState } from "react";
import { download } from "../report";
import type { Study } from "./model";
import {
  exportTutorBackup,
  MAX_TUTOR_BACKUP_BYTES,
  restoreTutorBackup,
} from "./backup";

export function TutorRecovery({
  onRestored,
  disabled = false,
  beforeRestore = () => true,
}: {
  onRestored: (studies: Study[]) => void;
  disabled?: boolean;
  beforeRestore?: () => boolean;
}) {
  const id = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const blocked = disabled || busy;

  async function exportBackup() {
    setBusy(true);
    setMessage("");
    try {
      download(
        "skillproof-project-tutor-backup.json",
        await exportTutorBackup(),
        "application/json",
      );
      setMessage(
        "Tutor backup downloaded. Keep it private: it includes selected source and answers.",
      );
    } catch {
      setMessage(
        "Could not export the tutor backup. Keep the browser data and try again. Backups must fit within 32 MB.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function restoreBackup() {
    if (!file || !confirmed || blocked || !beforeRestore()) return;
    setBusy(true);
    setMessage("");
    try {
      if (file.size > MAX_TUTOR_BACKUP_BYTES) throw new Error("Too large");
      const studies = await restoreTutorBackup(await file.text());
      onRestored(studies);
      setFile(undefined);
      if (fileInput.current) fileInput.current.value = "";
      setConfirmed(false);
      setMessage(
        "Tutor backup restored. Cloud approvals were not imported; review and approve any new cloud request.",
      );
    } catch {
      setMessage(
        "Could not restore this tutor backup. Choose a valid project tutor JSON backup under 32 MB. Existing sessions were preserved if validation or storage failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`}>Project tutor backup &amp; restore</h2>
      <p>
        Back up saved tutor sessions with their selected source files, lessons,
        questions, answers and feedback. Files stay on this device unless you
        share them.
      </p>
      <button disabled={blocked} onClick={() => void exportBackup()}>
        Download tutor backup
      </button>
      <label htmlFor={`${id}-file`}>
        Choose a project tutor JSON backup (maximum 32 MB)
      </label>
      <input
        id={`${id}-file`}
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        disabled={blocked}
        onChange={(event) => {
          setFile(event.target.files?.[0]);
          setConfirmed(false);
          setMessage("");
        }}
      />
      <label>
        <input
          type="checkbox"
          checked={confirmed}
          disabled={blocked || !file}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        I understand restoring replaces all saved project tutor sessions on this
        browser. I have downloaded any backup I want to keep.
      </label>
      <button
        disabled={blocked || !file || !confirmed}
        onClick={() => void restoreBackup()}
      >
        Replace tutor sessions from backup
      </button>
      <p role="status">{message}</p>
    </section>
  );
}
