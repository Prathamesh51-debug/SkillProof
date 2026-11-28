import { z } from "zod";
import { projectById, type Task } from "./curriculum";

const stageSchema = z.enum([
  "practice",
  "transfer",
  "waiting",
  "retention",
  "complete",
]);
const dateSchema = z.number().finite().nonnegative().max(8_640_000_000_000_000);
const counterSchema = z.int().positive().max(1_000_000_000);
const checkSchema = z.strictObject({
  name: z.string().max(100),
  passed: z.boolean(),
  detail: z.string().max(500).optional(),
});
const runSchema = z.strictObject({
  id: z.string().max(100),
  taskId: z.string().max(100),
  revision: counterSchema,
  stage: z.enum(["practice", "transfer", "retention"]),
  code: z.string().max(12_000),
  explanation: z.string().max(2_000),
  at: dateSchema,
  results: z.array(checkSchema).max(30),
  elapsedMs: z.number().finite().nonnegative().max(60_000),
});
const helpSchema = z.strictObject({
  kind: z.enum(["authored", "device", "cloud", "solution"]),
  at: z.number().finite().nonnegative(),
  revision: z.int().positive(),
});
export const sessionSchema = z.strictObject({
  id: z.enum(["cart", "booking", "analytics"]),
  generation: z.string().uuid(),
  stage: stageSchema,
  version: counterSchema,
  revision: counterSchema,
  code: z.string().max(12_000),
  explanation: z.string().max(2_000),
  prediction: z.string().max(100),
  startedAt: dateSchema,
  updatedAt: dateSchema,
  transferPassedAt: dateSchema.optional(),
  runs: z.array(runSchema).max(200),
  help: z.array(helpSchema).max(100),
  predictions: z
    .array(
      z.strictObject({
        answer: z.string().max(100),
        correct: z.boolean(),
        at: dateSchema,
      }),
    )
    .max(100),
});
export type Session = z.infer<typeof sessionSchema>;
export type Stage = Session["stage"];
export interface RunInput {
  taskId: string;
  revision: number;
  results: { name: string; passed: boolean; detail?: string }[];
  elapsedMs: number;
}

export function newSession(projectId: string, now = Date.now()): Session {
  const p = projectById(projectId);
  return sessionSchema.parse({
    id: p.id,
    generation: crypto.randomUUID(),
    stage: "practice",
    version: 1,
    revision: 1,
    code: p.tasks[0].starter,
    explanation: "",
    prediction: "",
    startedAt: now,
    updatedAt: now,
    runs: [],
    help: [],
    predictions: [],
  });
}
export function taskFor(s: Session): Task {
  return projectById(s.id).tasks[
    s.stage === "practice" ? 0 : s.stage === "transfer" ? 1 : 2
  ];
}
function change(s: Session, patch: Partial<Session>): Session {
  return sessionSchema.parse({
    ...s,
    ...patch,
    version: s.version + 1,
    updatedAt: Date.now(),
  });
}
export function editCode(s: Session, code: string): Session {
  if (s.stage === "waiting" || s.stage === "complete")
    throw new Error("Start an active challenge before editing.");
  return code === s.code ? s : change(s, { code, revision: s.revision + 1 });
}
export function saveExplanation(s: Session, explanation: string): Session {
  return change(s, { explanation });
}
export function savePrediction(s: Session, prediction: string): Session {
  if (!projectById(s.id).prediction.options.includes(prediction))
    throw new Error("Choose one prediction.");
  if (s.stage !== "practice")
    throw new Error("Predictions belong to the practice stage.");
  if (s.predictions.length >= 100)
    throw new Error(
      "Prediction history is full. Back up and reset this project.",
    );
  return change(s, {
    prediction,
    predictions: [
      ...s.predictions,
      {
        answer: prediction,
        correct: prediction === projectById(s.id).prediction.answer,
        at: Date.now(),
      },
    ],
  });
}
export function currentRun(s: Session) {
  return s.runs.findLast(
    (r) => r.revision === s.revision && r.taskId === taskFor(s).id,
  );
}
export function isPassing(s: Session): boolean {
  const r = currentRun(s);
  return (
    !!r &&
    r.results.length === taskFor(s).cases.length &&
    r.results.every((c) => c.passed)
  );
}
export function saveRun(
  s: Session,
  input: RunInput,
  now = Date.now(),
): Session {
  if (input.revision !== s.revision || input.taskId !== taskFor(s).id)
    throw new Error(
      "The code or challenge changed. Run the current version again.",
    );
  if (!["practice", "transfer", "retention"].includes(s.stage))
    throw new Error("This challenge is not active.");
  const names = taskFor(s).cases.map((c) => c.name);
  if (
    input.results.length !== names.length ||
    input.results.some((c, i) => c.name !== names[i])
  )
    throw new Error("Incomplete or invalid test results.");
  if (s.runs.length >= 200)
    throw new Error(
      "Attempt history is full. Download a backup and reset this project to start a new record.",
    );
  const run = runSchema.parse({
    ...input,
    id: crypto.randomUUID(),
    code: s.code,
    explanation: s.explanation,
    stage: s.stage,
    at: now,
  });
  return change(s, { runs: [...s.runs, run] });
}
export function recordHelp(
  s: Session,
  kind: "authored" | "device" | "cloud" | "solution",
): Session {
  if (s.stage !== "practice")
    throw new Error("Coaching is disabled during independent challenges.");
  if (s.help.length >= 100)
    throw new Error(
      "Assistance history is full. Back up and reset this project.",
    );
  return change(s, {
    help: [...s.help, { kind, at: Date.now(), revision: s.revision }],
  });
}
export function retentionDue(s: Session): number | undefined {
  return s.transferPassedAt === undefined
    ? undefined
    : s.transferPassedAt + 86_400_000;
}
export function advance(s: Session, now = Date.now()): Session {
  const tasks = projectById(s.id).tasks;
  if (s.stage === "waiting") {
    if (now < retentionDue(s)!)
      throw new Error(
        "The retention check opens 24 hours after your transfer pass.",
      );
    return change(s, {
      stage: "retention",
      code: tasks[2].starter,
      revision: s.revision + 1,
    });
  }
  if (!isPassing(s))
    throw new Error(
      "Pass every check with the current code before continuing.",
    );
  if (s.stage === "practice") {
    if (s.explanation.trim().length < 30)
      throw new Error(
        "Explain the original code in at least 30 characters first.",
      );
    if (s.prediction !== projectById(s.id).prediction.answer)
      throw new Error("Check your prediction of the original code first.");
    return change(s, {
      stage: "transfer",
      code: tasks[1].starter,
      revision: s.revision + 1,
    });
  }
  if (s.stage === "transfer")
    return change(s, { stage: "waiting", transferPassedAt: currentRun(s)!.at });
  if (s.stage === "retention") return change(s, { stage: "complete" });
  throw new Error("This session is complete.");
}
export function readBackup(text: string): Session[] {
  if (text.length > 32_000_000)
    throw new Error("Backup is too large (maximum 32 MB).");
  const data = z
    .strictObject({
      version: z.literal(1),
      sessions: z.array(sessionSchema).max(3),
    })
    .parse(JSON.parse(text));
  if (new Set(data.sessions.map((s) => s.id)).size !== data.sessions.length)
    throw new Error("Duplicate sessions in backup.");
  for (const s of data.sessions) {
    const p = projectById(s.id);
    const order = ["practice", "transfer", "retention"];
    const stageIndex =
      s.stage === "practice"
        ? 0
        : s.stage === "transfer" || s.stage === "waiting"
          ? 1
          : 2;
    for (const r of s.runs) {
      const t = p.tasks[order.indexOf(r.stage)];
      if (
        !t ||
        t.id !== r.taskId ||
        r.revision > s.revision ||
        order.indexOf(r.stage) > stageIndex ||
        r.results.length !== t.cases.length ||
        r.results.some((c, i) => c.name !== t.cases[i]!.name)
      )
        throw new Error("Invalid authored run history.");
    }
    if (new Set(s.runs.map((r) => r.id)).size !== s.runs.length)
      throw new Error("Duplicate attempts in backup.");
    const passed = (stage: string) =>
      s.runs.some((r) => r.stage === stage && r.results.every((c) => c.passed));
    if (
      stageIndex > 0 &&
      (!passed("practice") ||
        s.explanation.trim().length < 30 ||
        s.prediction !== p.prediction.answer)
    )
      throw new Error("Missing practice milestone evidence.");
    if (
      s.predictions.some(
        (e) =>
          !p.prediction.options.includes(e.answer) ||
          e.correct !== (e.answer === p.prediction.answer),
      ) ||
      (s.prediction && s.predictions.at(-1)?.answer !== s.prediction)
    )
      throw new Error("Invalid prediction history.");
    if (["waiting", "retention", "complete"].includes(s.stage)) {
      if (
        s.transferPassedAt === undefined ||
        s.transferPassedAt + 86_400_000 > 8_640_000_000_000_000 ||
        !s.runs.some(
          (r) =>
            r.stage === "transfer" &&
            r.at === s.transferPassedAt &&
            r.results.every((c) => c.passed),
        )
      )
        throw new Error("Missing transfer milestone evidence.");
      if (
        s.runs.some((r) => r.stage === "retention" && r.at < retentionDue(s)!)
      )
        throw new Error("Retention attempt precedes its opening time.");
    }
    if (s.stage === "complete" && !passed("retention"))
      throw new Error("Missing delayed retention evidence.");
  }
  return data.sessions;
}
