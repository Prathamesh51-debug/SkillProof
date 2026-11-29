import { z } from "zod";
import { parseModelJson } from "../ai/model-json";
import { isExactSourceQuote, locateQuestionSource } from "./context";
import type { SourceFile } from "./model";

export const MAX_SAVED_LESSONS = 30;
export const teachingStages = ["overview", "flow", "code"] as const;
export type TeachingStage = (typeof teachingStages)[number];

const citationSchema = z.strictObject({
  sourcePath: z.string().min(1).max(250),
  quote: z.string().min(1).max(4000),
});
const generatedLessonSchema = z.strictObject({
  title: z.string().trim().min(1).max(150),
  explanation: z.string().trim().min(1).max(4000),
  evidence: z.array(citationSchema).min(1).max(6),
  unknowns: z.array(z.string().trim().min(1).max(500)).max(8),
});
const lessonSchema = generatedLessonSchema.extend({
  evidence: z
    .array(
      citationSchema.extend({ startUtf16: z.number().int().nonnegative() }),
    )
    .min(1)
    .max(6),
});
export type Lesson = z.infer<typeof lessonSchema>;

export const savedLessonSchema = z.strictObject({
  stage: z.enum(teachingStages),
  lesson: lessonSchema,
  source: z.enum(["ON_DEVICE", "IN_CLOUD"]),
  contextSummary: z.string().trim().min(1).max(2000),
});
export type SavedLesson = z.infer<typeof savedLessonSchema>;

export function validateLessonEvidence(
  lesson: Lesson,
  files: SourceFile[],
): void {
  for (const { sourcePath, quote, startUtf16 } of lesson.evidence) {
    const file = files.find((candidate) => candidate.path === sourcePath);
    if (!file || !isExactSourceQuote(file.text, quote, startUtf16))
      throw new Error(
        "The lesson source location does not match its exact UTF-16 quote.",
      );
  }
}

export function readLesson(
  raw: string,
  files: SourceFile[],
  payload: string,
): Lesson {
  if (raw.length > 30000) throw new Error("Lesson response is too large.");
  const generated = generatedLessonSchema.parse(parseModelJson(raw));
  const lesson = {
    ...generated,
    evidence: generated.evidence.map((citation) => ({
      ...citation,
      startUtf16: locateQuestionSource(citation, payload),
    })),
  };
  validateLessonEvidence(lesson, files);
  return lesson;
}
