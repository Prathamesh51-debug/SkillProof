import Dexie, { type Table } from "dexie";
import { newSession, readBackup, sessionSchema, type Session } from "./domain";

export function createStore(name = "skillproof-v1") {
  const db = new Dexie(name);
  const channel =
    typeof window !== "undefined" && "BroadcastChannel" in window
      ? new BroadcastChannel(name)
      : undefined;
  const listeners = new Set<() => void>();
  if (channel)
    channel.onmessage = () => {
      for (const listener of listeners) listener();
    };
  db.version(1).stores({ sessions: "id,updatedAt" });
  const sessions: Table<Session, string> = db.table("sessions");
  return {
    async list(): Promise<Session[]> {
      return (await sessions.toArray()).map((s) => sessionSchema.parse(s));
    },
    async save(session: Session, expectedVersion: number | undefined) {
      const parsed = sessionSchema.parse(session);
      await db.transaction("rw", sessions, async () => {
        const old = await sessions.get(parsed.id);
        if (
          old?.version !== expectedVersion ||
          (old && old.generation !== parsed.generation)
        )
          throw new Error(
            "This session changed in another tab. Reload before saving; copy your unsaved code first.",
          );
        if (old && parsed.version <= old.version)
          throw new Error("The saved version must advance.");
        await sessions.put(parsed);
      });
      channel?.postMessage("changed");
    },
    async restore(text: string) {
      const imported = readBackup(text);
      const replacements = imported.map((s) =>
        sessionSchema.parse({
          ...s,
          version: 1,
          generation: crypto.randomUUID(),
        }),
      );
      await db.transaction("rw", sessions, async () => {
        await sessions.clear();
        await sessions.bulkPut(replacements);
      });
      channel?.postMessage("changed");
    },
    async reset(
      id: string,
      expectedGeneration: string,
      expectedVersion: number,
    ) {
      const fresh = await db.transaction("rw", sessions, async () => {
        const old = await sessions.get(id);
        if (
          old?.generation !== expectedGeneration ||
          old.version !== expectedVersion
        )
          throw new Error("This session changed in another tab.");
        const fresh = newSession(id);
        await sessions.put(fresh);
        return fresh;
      });
      channel?.postMessage("changed");
      return fresh;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    close: () => {
      channel?.close();
      db.close();
    },
  };
}
export const store = createStore();
