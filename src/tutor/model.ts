import { z } from "zod";
import { parseModelJson } from "../ai/model-json";
import { exclusionReason } from "./import-policy";
import { buildContext, type TutorOperation } from "./context";
import { MAX_SAVED_LESSONS, savedLessonSchema } from "./lessons";
export {
  describeContext,
  contextReport,
  locateQuestionSource,
} from "./context";

export const configSchema = z.strictObject({
  goal: z.string().trim().min(1).max(2000),
  count: z.number().int().min(1).max(100),
  difficulty: z.enum(["beginner", "intermediate", "advanced", "adaptive"]),
  styles: z.string().trim().min(1).max(500),
});
export type TutorConfig = z.infer<typeof configSchema>;
export const fileSchema = z.strictObject({
  path: z.string().min(1).max(250),
  text: z.string().min(1).max(40000),
});
export type SourceFile = z.infer<typeof fileSchema>;
export function readOutline(text: string): string[] {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length > 20)
    throw new Error("Use at most 20 outline topics; no topics were removed.");
  if (lines.some((line) => line.length > 150))
    throw new Error(
      "Keep each outline topic within 150 characters before generating a question.",
    );
  return lines;
}
export function allowedPath(path: string): boolean {
  return exclusionReason(path) === undefined;
}
export function validateFiles(input: unknown): SourceFile[] {
  const files = z.array(fileSchema).min(1).max(100).parse(input);
  if (new Set(files.map((f) => f.path)).size !== files.length)
    throw new Error("Duplicate source paths.");
  if (files.some((f) => !allowedPath(f.path) || f.text.includes("\0")))
    throw new Error("Unsupported or private source file.");
  if (files.reduce((n, f) => n + f.text.length, 0) > 120000)
    throw new Error(
      "Select at most 120,000 source characters. Narrow the file selection.",
    );
  return files;
}
const questionSchema = z.strictObject({
  outline: z.array(z.string().min(1).max(150)).min(1).max(20),
  topic: z.string().min(1).max(150),
  question: z.string().min(1).max(3000),
  sourcePath: z.string().min(1).max(250),
  quote: z.string().min(1).max(4000),
  hypothetical: z.boolean(),
});
export type Question = z.infer<typeof questionSchema>;
export const assessmentSchema = z.strictObject({
  feedback: z.string().min(1).max(4000),
  assessment: z.enum(["supported", "partial", "needs-practice", "uncertain"]),
  followUp: z.string().min(1).max(1000),
});
export type Assessment = z.infer<typeof assessmentSchema>;
export const turnSchema = z.strictObject({
  question: questionSchema,
  answer: z.string().max(5000),
  assessment: assessmentSchema.optional(),
  source: z.enum(["ON_DEVICE", "IN_CLOUD"]),
  assessmentSource: z.enum(["ON_DEVICE", "IN_CLOUD"]).optional(),
  sourceStartUtf16: z.number().int().nonnegative().optional(),
});
export type Turn = z.infer<typeof turnSchema>;
export function readQuestion(
  raw: string,
  files: SourceFile[],
  previousTurns: Turn[] = [],
): Question {
  if (raw.length > 16000) throw new Error("Question response is too large.");
  const q = questionSchema.parse(parseModelJson(raw));
  const file = files.find((f) => f.path === q.sourcePath);
  if (!file?.text.includes(q.quote))
    throw new Error(
      "AI cited a source quote that is not in the selected files. Retry.",
    );
  const normalized = (text: string) =>
    text.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
  if (
    previousTurns.some(
      (turn) => normalized(turn.question.question) === normalized(q.question),
    )
  )
    throw new Error(
      "AI repeated a previous question. Retry for a new question.",
    );
  return q;
}
export function readAssessment(raw: string): Assessment {
  if (raw.length > 10000) throw new Error("Feedback response is too large.");
  return assessmentSchema.parse(parseModelJson(raw));
}
export function makePayload(
  files: SourceFile[],
  config: TutorConfig,
  turns: Turn[],
  operation: TutorOperation,
  answer: string,
  mode: "device" | "cloud",
  direction = "",
): string {
  validateFiles(files);
  const checkedConfig = configSchema.parse(config);
  const checkedTurns = z.array(turnSchema).max(100).parse(turns);
  z.string().max(5000).parse(answer);
  z.string().max(10000).parse(direction);
  return buildContext(
    files,
    checkedConfig,
    checkedTurns,
    operation,
    answer,
    mode,
    direction,
  );
}
export const studySchema = z.strictObject({
  id: z.string().uuid(),
  version: z.number().int().positive(),
  name: z.string().min(1).max(150),
  files: z.array(fileSchema).min(1).max(100),
  config: configSchema,
  outline: z.array(z.string().max(150)).max(20),
  turns: z.array(turnSchema).max(100),
  lessons: z.array(savedLessonSchema).max(MAX_SAVED_LESSONS).optional(),
  updatedAt: z.number(),
});
export type Study = z.infer<typeof studySchema>;
