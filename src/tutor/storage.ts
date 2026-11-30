import Dexie, { type Table } from "dexie";
import { validateLessonEvidence } from "./lessons";
import { isExactSourceQuote } from "./context";
import { readQuestion, studySchema, validateFiles, type Study } from "./model";
const db = new Dexie("skillproof-project-tutor-v1");
db.version(1).stores({ studies: "id,updatedAt" });
const table: Table<Study, string> = db.table("studies");
const changedMessage =
  "This learning session changed in another tab. Reload before continuing.";

export function validateStoredStudy(input: unknown): Study {
  const study = studySchema.parse(input);
  validateFiles(study.files);
  if (
    !Number.isSafeInteger(study.version) ||
    !Number.isFinite(study.updatedAt) ||
    study.updatedAt < 0 ||
    study.turns.length > study.config.count
  )
    throw new Error("Invalid learning session history.");
  for (const turn of study.turns) {
    readQuestion(JSON.stringify(turn.question), study.files);
    const file = study.files.find(
      (file) => file.path === turn.question.sourcePath,
    )!;
    const offset =
      turn.sourceStartUtf16 ?? file.text.indexOf(turn.question.quote);
    if (!isExactSourceQuote(file.text, turn.question.quote, offset))
      throw new Error(
        "The saved source location does not match its exact UTF-16 quote.",
      );
  }
  for (const { lesson } of study.lessons ?? [])
    validateLessonEvidence(lesson, study.files);
  return study;
}
export async function listStudies() {
  return (await table.orderBy("updatedAt").reverse().toArray()).map(
    validateStoredStudy,
  );
}
export async function getCurrentStudy(id: string): Promise<Study> {
  const study = await table.get(id);
  if (!study) throw new Error(changedMessage);
  return validateStoredStudy(study);
}
export async function assertStudyVersion(
  id: string,
  version: number,
): Promise<void> {
  if ((await getCurrentStudy(id)).version !== version)
    throw new Error(changedMessage);
}
export async function replaceStudies(studies: Study[]): Promise<Study[]> {
  const parsed = studies.map(validateStoredStudy);
  return db.transaction("rw", table, async () => {
    // Fresh identities prevent holders of a pre-restore version from passing CAS,
    // including when the restored backup contains that exact saved version.
    const usedIds = new Set([
      ...(await table.toCollection().primaryKeys()),
      ...parsed.map((study) => study.id),
    ]);
    const restored = parsed.map((study) => {
      let id: string;
      do id = crypto.randomUUID();
      while (usedIds.has(id));
      usedIds.add(id);
      return validateStoredStudy({ ...study, id, version: 1 });
    });
    await table.clear();
    await table.bulkAdd(restored);
    return restored;
  });
}
export async function saveStudy(
  study: Study,
  expectedVersion: number | undefined,
  recheck: () => void = () => {},
) {
  const parsed = validateStoredStudy(study);
  await db.transaction("rw", table, async () => {
    const old = await table.get(parsed.id);
    recheck();
    if (
      old?.version !== expectedVersion ||
      (old ? parsed.version !== old.version + 1 : parsed.version !== 1)
    )
      throw new Error(changedMessage);
    await table.put(parsed);
    recheck();
  });
}
export function sessionTime() {
  return Date.now();
}
