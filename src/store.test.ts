import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createStore } from "./store";
import { newSession, editCode } from "./domain";

describe("local learner vault", () => {
  it("persists and rejects stale tab writes", async () => {
    const db = createStore(`test-${crypto.randomUUID()}`);
    const first = newSession("cart");
    await db.save(first, undefined);
    const updated = editCode(first, "function solve() { return 10; }");
    await db.save(updated, first.version);
    await expect(
      db.save(editCode(first, "stale"), first.version),
    ).rejects.toThrow(/another tab/i);
    expect((await db.list())[0]!.code).toContain("return 10");
    await db.close();
  });
  it("restores a whole valid backup and gives imported records fresh versions", async () => {
    const db = createStore(`test-${crypto.randomUUID()}`);
    const session = newSession("booking");
    await db.save(session, undefined);
    await db.restore(JSON.stringify({ version: 1, sessions: [session] }));
    await expect(
      db.save(editCode(session, "stale"), session.version),
    ).rejects.toThrow(/another tab/i);
    expect((await db.list())[0]!.generation).not.toBe(session.generation);
    await db.close();
  });
  it("preserves records when a backup has an overflowing storage version", async () => {
    const db = createStore(`test-${crypto.randomUUID()}`);
    const s = newSession("cart");
    await db.save(s, undefined);
    await expect(
      db.restore(
        JSON.stringify({
          version: 1,
          sessions: [{ ...s, version: Number.MAX_SAFE_INTEGER }],
        }),
      ),
    ).rejects.toThrow();
    expect((await db.list())[0]!.generation).toBe(s.generation);
    await db.close();
  });
  it("refuses a reset from a tab with an outdated version", async () => {
    const db = createStore(`test-${crypto.randomUUID()}`);
    const s = newSession("cart");
    await db.save(s, undefined);
    await db.save(editCode(s, "function solve() { return 7; }"), s.version);
    await expect(db.reset(s.id, s.generation, s.version)).rejects.toThrow(
      /another tab/i,
    );
    expect((await db.list())[0]!.code).toContain("return 7");
    await db.close();
  });
});
