import Dexie, { type Table } from "dexie";
import { studySchema, validateFiles, type Study } from "./model";
const db = new Dexie("skillproof-project-tutor-v1");
db.version(1).stores({ studies: "id,updatedAt" });
const table: Table<Study, string> = db.table("studies");
export async function listStudies() {
  return (await table.orderBy("updatedAt").reverse().toArray()).map((s) =>
    studySchema.parse(s),
  );
}
export async function saveStudy(
  study: Study,
  expectedVersion: number | undefined,
  recheck: () => void = () => {},
) {
  const parsed = studySchema.parse(study);
  validateFiles(parsed.files);
  await db.transaction("rw", table, async () => {
    const old = await table.get(parsed.id);
    recheck();
    if (
      old?.version !== expectedVersion ||
      (old && parsed.version !== old.version + 1)
    )
      throw new Error(
        "This learning session changed in another tab. Reload before continuing.",
      );
    await table.put(parsed);
    recheck();
  });
}
export function sessionTime() {
  return Date.now();
}
