import { z } from "zod";
import { studySchema, type Study } from "./model";
import { listStudies, replaceStudies, validateStoredStudy } from "./storage";

export const MAX_TUTOR_BACKUP_BYTES = 32_000_000;
const backupSchema = z.strictObject({
  format: z.literal("skillproof-project-tutor"),
  version: z.literal(1),
  studies: z.array(studySchema),
});

function checkSize(text: string): void {
  if (
    text.length > MAX_TUTOR_BACKUP_BYTES ||
    new TextEncoder().encode(text).byteLength > MAX_TUTOR_BACKUP_BYTES
  )
    throw new Error("Tutor backup is too large (maximum 32 MB).");
}

export async function exportTutorBackup(): Promise<string> {
  const studies = await listStudies();
  const text = JSON.stringify({
    format: "skillproof-project-tutor",
    version: 1,
    studies,
  });
  checkSize(text);
  return text;
}

export async function restoreTutorBackup(text: string): Promise<Study[]> {
  checkSize(text);
  const backup = backupSchema.parse(JSON.parse(text));
  const studies = backup.studies.map(validateStoredStudy);
  if (new Set(studies.map((study) => study.id)).size !== studies.length)
    throw new Error("Duplicate learning sessions in tutor backup.");
  // Validation finishes before opening the replacement transaction. Grants are
  // ephemeral and are neither part of this strict envelope nor a Study record.
  return replaceStudies(studies);
}
