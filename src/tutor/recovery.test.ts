import "fake-indexeddb/auto";
import Dexie from "dexie";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Study } from "./model";
import * as storage from "./storage";
import { exportTutorBackup, restoreTutorBackup } from "./backup";

const vault = new Dexie("skillproof-project-tutor-v1");
vault.version(1).stores({ studies: "id,updatedAt" });
const records = vault.table<Study, string>("studies");
function study(name = "Synthetic project"): Study {
  return {
    id: crypto.randomUUID(),
    version: 1,
    name,
    files: [{ path: "src/cart.ts", text: "export const total = 2;" }],
    config: {
      goal: "Explain totals",
      count: 2,
      difficulty: "beginner",
      styles: "Explain",
    },
    outline: ["Totals"],
    turns: [
      {
        question: {
          outline: ["Totals"],
          topic: "Totals",
          question: "What value is exported?",
          sourcePath: "src/cart.ts",
          quote: "total = 2",
          hypothetical: false,
        },
        answer: "Two",
        source: "ON_DEVICE",
        sourceStartUtf16: "export const total = 2;".indexOf("total = 2"),
      },
    ],
    updatedAt: 1000,
  };
}
function backup(studies: unknown[]): string {
  return JSON.stringify({
    format: "skillproof-project-tutor",
    version: 1,
    studies,
  });
}
beforeEach(async () => {
  await records.clear();
});

describe("project tutor recovery", () => {
  it("exports all studies and restores their full content under fresh identities", async () => {
    const first = study();
    const second = study("Another synthetic project");
    await storage.saveStudy(first, undefined);
    await storage.saveStudy(second, undefined);
    const text = await exportTutorBackup();
    expect(JSON.parse(text)).toMatchObject({
      format: "skillproof-project-tutor",
      version: 1,
    });
    const restored = await restoreTutorBackup(text);
    expect(restored.map((s) => s.name).sort()).toEqual([
      "Another synthetic project",
      "Synthetic project",
    ]);
    expect(
      restored.every(
        (s) => s.id !== first.id && s.id !== second.id && s.version === 1,
      ),
    ).toBe(true);
    expect(
      (await storage.listStudies()).map((s) => s.turns[0]?.answer),
    ).toEqual(["Two", "Two"]);
  });

  it("restores a legacy study and a lesson with its exact offset and inference source", async () => {
    const legacy = study();
    const current = {
      ...study("Current project"),
      lessons: [
        {
          stage: "flow" as const,
          lesson: {
            title: "Where the total starts",
            explanation: "The selected source initializes the total with 2.",
            evidence: [
              { sourcePath: "src/cart.ts", quote: "total = 2", startUtf16: 13 },
            ],
            unknowns: ["The caller is not in these excerpts."],
          },
          source: "IN_CLOUD" as const,
          contextSummary: "One selected file was supplied.",
        },
      ],
    };
    const restored = await restoreTutorBackup(backup([legacy, current]));
    expect(restored[0]?.lessons).toBeUndefined();
    expect(restored[1]?.lessons).toEqual(current.lessons);
    expect(
      JSON.parse(await exportTutorBackup()).studies.find(
        (record: Study) => record.id === restored[1]?.id,
      ).lessons,
    ).toEqual(current.lessons);
  });

  it("rejects invalid lesson stages, offsets and history sizes before replacing studies", async () => {
    const saved = study();
    await storage.saveStudy(saved, undefined);
    const lesson = {
      stage: "code",
      lesson: {
        title: "A total starts at two",
        explanation: "The variable is initialized with two.",
        evidence: [
          { sourcePath: "src/cart.ts", quote: "total = 2", startUtf16: 13 },
        ],
        unknowns: [],
      },
      source: "ON_DEVICE",
      contextSummary: "One selected file was supplied.",
    };
    for (const lessons of [
      [{ ...lesson, stage: "quiz" }],
      [
        {
          ...lesson,
          lesson: {
            ...lesson.lesson,
            evidence: [{ ...lesson.lesson.evidence[0], startUtf16: 12 }],
          },
        },
      ],
      [
        {
          ...lesson,
          lesson: {
            ...lesson.lesson,
            evidence: [
              { ...lesson.lesson.evidence[0], sourcePath: "src/missing.ts" },
            ],
          },
        },
      ],
      Array(31).fill(lesson),
    ]) {
      await expect(
        restoreTutorBackup(backup([{ ...study(), lessons }])),
      ).rejects.toThrow();
      expect((await storage.listStudies()).map((record) => record.id)).toEqual([
        saved.id,
      ]);
    }
  });

  it("never reuses an imported identity even if UUID allocation collides", async () => {
    const imported = study();
    const freshId = crypto.randomUUID();
    const uuid = vi
      .spyOn(crypto, "randomUUID")
      .mockReturnValueOnce(
        imported.id as `${string}-${string}-${string}-${string}-${string}`,
      )
      .mockReturnValueOnce(
        freshId as `${string}-${string}-${string}-${string}-${string}`,
      );
    try {
      expect((await restoreTutorBackup(backup([imported])))[0]?.id).toBe(
        freshId,
      );
    } finally {
      uuid.mockRestore();
    }
  });

  it("rolls back the entire replacement if IndexedDB fails partway through writing", async () => {
    const saved = study();
    await storage.saveStudy(saved, undefined);
    const originalAdd = IDBObjectStore.prototype.add;
    let writes = 0;
    const add = vi
      .spyOn(IDBObjectStore.prototype, "add")
      .mockImplementation(function (
        this: IDBObjectStore,
        ...args: Parameters<IDBObjectStore["add"]>
      ) {
        if (++writes === 2)
          throw new DOMException(
            "Synthetic quota failure",
            "QuotaExceededError",
          );
        return originalAdd.apply(this, args);
      });
    try {
      await expect(
        restoreTutorBackup(backup([study(), study()])),
      ).rejects.toThrow();
    } finally {
      add.mockRestore();
    }
    expect((await storage.listStudies()).map((s) => s.id)).toEqual([saved.id]);
  });

  it("preserves saved studies on malformed, foreign, or unapproved backup fields", async () => {
    const saved = study();
    await storage.saveStudy(saved, undefined);
    for (const text of [
      "{broken",
      JSON.stringify({ version: 1, sessions: [] }),
      backup([{ ...study(), grant: { payload: "unapproved" } }]),
      JSON.stringify({
        format: "skillproof-project-tutor",
        version: 1,
        studies: [],
        approval: true,
      }),
    ]) {
      await expect(restoreTutorBackup(text)).rejects.toThrow();
      expect((await storage.listStudies())[0]?.id).toBe(saved.id);
    }
  });

  it("rejects invalid source citations, duplicate source paths and duplicate study IDs before replacing data", async () => {
    const saved = study();
    await storage.saveStudy(saved, undefined);
    const missingQuote = study();
    missingQuote.turns[0]!.question.quote = "not in the source";
    const missingFile = study();
    missingFile.turns[0]!.question.sourcePath = "src/missing.ts";
    const duplicatePaths = study();
    duplicatePaths.files.push({ ...duplicatePaths.files[0]! });
    const duplicateId = study();
    const badLocation = study();
    badLocation.turns[0]!.sourceStartUtf16 = 999;
    for (const entries of [
      [missingQuote],
      [missingFile],
      [duplicatePaths],
      [duplicateId, duplicateId],
      [badLocation],
    ]) {
      await expect(restoreTutorBackup(backup(entries))).rejects.toThrow();
      expect((await storage.listStudies())[0]?.id).toBe(saved.id);
    }
  });

  it("rejects restored question offsets that split UTF-16 characters and preserves existing sessions", async () => {
    const saved = study();
    await storage.saveStudy(saved, undefined);
    for (const [quote, start] of [
      ["\uD83D", 0],
      ["\uDEA6", 1],
    ] as const) {
      const invalid = study();
      invalid.files[0]!.text = "🚦 route";
      invalid.turns[0]!.question.quote = quote;
      invalid.turns[0]!.sourceStartUtf16 = start;
      await expect(restoreTutorBackup(backup([invalid]))).rejects.toThrow();
      expect((await storage.listStudies()).map((record) => record.id)).toEqual([
        saved.id,
      ]);
    }
    const legacyInvalid = study();
    legacyInvalid.files[0]!.text = "🚦 route";
    legacyInvalid.turns[0]!.question.quote = "\uD83D";
    delete legacyInvalid.turns[0]!.sourceStartUtf16;
    await expect(restoreTutorBackup(backup([legacyInvalid]))).rejects.toThrow();
    expect((await storage.listStudies()).map((record) => record.id)).toEqual([
      saved.id,
    ]);
    const valid = study();
    valid.files[0]!.text = "🚦 route";
    valid.turns[0]!.question.quote = "🚦";
    valid.turns[0]!.sourceStartUtf16 = 0;
    const [restored] = await restoreTutorBackup(backup([valid]));
    expect(restored?.turns[0]?.question.quote).toBe("🚦");
    expect(restored?.turns[0]?.sourceStartUtf16).toBe(0);
  });

  it("rejects question histories beyond the configured count and unsafe versions", async () => {
    const excessive = study();
    excessive.config.count = 1;
    excessive.turns.push(structuredClone(excessive.turns[0]!));
    await expect(restoreTutorBackup(backup([excessive]))).rejects.toThrow();
    await expect(
      restoreTutorBackup(
        backup([{ ...study(), version: Number.MAX_SAFE_INTEGER + 1 }]),
      ),
    ).rejects.toThrow();
  });

  it("enforces the 32 MB UTF-8 input limit before parsing or replacing data", async () => {
    const saved = study();
    await storage.saveStudy(saved, undefined);
    await expect(
      restoreTutorBackup('"' + "é".repeat(16_000_000) + '"'),
    ).rejects.toThrow(/32 MB/i);
    expect((await storage.listStudies())[0]?.id).toBe(saved.id);
  });

  it("rejects old-tab writes and freshness checks after restore removes their identity", async () => {
    const saved = study();
    await storage.saveStudy(saved, undefined);
    const [restored] = await restoreTutorBackup(backup([saved]));
    await expect(
      storage.assertStudyVersion(saved.id, saved.version),
    ).rejects.toThrow(/another tab/i);
    await expect(
      storage.saveStudy({ ...saved, version: 2, name: "stale" }, saved.version),
    ).rejects.toThrow(/another tab/i);
    expect((await storage.getCurrentStudy(restored!.id)).name).toBe(
      "Synthetic project",
    );
  });

  it("reads durable state and rejects a stale version after a second tab writes", async () => {
    const saved = study();
    await storage.saveStudy(saved, undefined);
    await records.put({ ...saved, version: 2, name: "Edited in another tab" });
    expect((await storage.getCurrentStudy(saved.id)).name).toBe(
      "Edited in another tab",
    );
    await expect(storage.assertStudyVersion(saved.id, 1)).rejects.toThrow(
      /another tab/i,
    );
    await expect(
      storage.assertStudyVersion(saved.id, 2),
    ).resolves.toBeUndefined();
  });

  it("rolls back a save if its final current-state recheck fails", async () => {
    const saved = study();
    await storage.saveStudy(saved, undefined);
    let checks = 0;
    await expect(
      storage.saveStudy({ ...saved, version: 2 }, 1, () => {
        if (++checks === 2) throw new Error("revoked");
      }),
    ).rejects.toThrow("revoked");
    expect((await storage.getCurrentStudy(saved.id)).version).toBe(1);
  });
});
