import { z } from "zod";
import type { Question, SourceFile, Turn, TutorConfig } from "./model";

export type TutorOperation = "lesson" | "question" | "assessment";

type SourceManifest = {
  path: string;
  chars: number;
  ranges: [number, number][];
  questions: number;
};
export type ContextReport = {
  scope: string;
  sources: SourceManifest[];
  history: {
    total: number;
    included: number;
    omitted: number;
    compacted: number;
  };
};
type Excerpt = SourceFile & { startUtf16: number; endUtf16: number };
const excerptsSchema = z.array(
  z
    .object({
      path: z.string(),
      text: z.string(),
      startUtf16: z.number().int().nonnegative(),
      endUtf16: z.number().int().nonnegative(),
    })
    .refine((file) => file.endUtf16 - file.startUtf16 === file.text.length),
);

function splitsSurrogatePair(text: string, offset: number): boolean {
  return (
    offset > 0 &&
    offset < text.length &&
    /[\uD800-\uDBFF]/u.test(text[offset - 1]!) &&
    /[\uDC00-\uDFFF]/u.test(text[offset]!)
  );
}

export function isExactSourceQuote(
  text: string,
  quote: string,
  startUtf16: number,
): boolean {
  const end = startUtf16 + quote.length;
  return (
    Number.isSafeInteger(startUtf16) &&
    startUtf16 >= 0 &&
    text.slice(startUtf16, end) === quote &&
    !splitsSurrogatePair(text, startUtf16) &&
    !splitsSurrogatePair(text, end)
  );
}

export function locateQuestionSource(
  citation: Pick<Question, "sourcePath" | "quote">,
  payload: string,
): number {
  const excerpts = excerptsSchema.parse(JSON.parse(payload).files);
  let offset: number | undefined;
  for (const excerpt of excerpts) {
    if (excerpt.path !== citation.sourcePath) continue;
    const local = excerpt.text.indexOf(citation.quote);
    if (local < 0) continue;
    const absolute = excerpt.startUtf16 + local;
    if (
      excerpt.text.indexOf(citation.quote, local + 1) >= 0 ||
      (offset !== undefined && offset !== absolute)
    )
      throw new Error(
        "The source quote is ambiguous in the request excerpts because it has multiple occurrences. Regenerate with a longer unique quote or narrow the selected source.",
      );
    if (!isExactSourceQuote(excerpt.text, citation.quote, local))
      throw new Error(
        "The source quote splits a UTF-16 character. Regenerate the response.",
      );
    offset = absolute;
  }
  if (offset === undefined)
    throw new Error(
      "AI source quote is not in the supplied request excerpts. Regenerate the response.",
    );
  return offset;
}

// These are deterministic excerpts and counts, not a model-written memory.
// The complete source and learning record remain in the IndexedDB Study.
export function buildContext(
  files: SourceFile[],
  config: TutorConfig,
  turns: Turn[],
  operation: TutorOperation,
  answer: string,
  mode: "device" | "cloud",
  direction: string,
): string {
  const limit = mode === "device" ? 16000 : 180000;
  const latest = turns.at(-1);
  if (operation === "assessment" && !latest)
    throw new Error("An assessment needs the current question.");
  for (const turn of turns) {
    if (turn.sourceStartUtf16 === undefined) continue;
    const file = files.find((file) => file.path === turn.question.sourcePath);
    if (
      !file ||
      !isExactSourceQuote(file.text, turn.question.quote, turn.sourceStartUtf16)
    )
      throw new Error(
        "Stored source offset does not match the exact original quote. Regenerate the question or start a new session.",
      );
  }
  const sources: SourceManifest[] = files.map((file) => ({
    path: file.path,
    chars: file.text.length,
    ranges: [],
    questions: turns.filter((turn) => turn.question.sourcePath === file.path)
      .length,
  }));
  const assessments = {
    supported: 0,
    partial: 0,
    "needs-practice": 0,
    uncertain: 0,
  };
  const topics = new Map<string, number>();
  for (const turn of turns) {
    if (turn.assessment) assessments[turn.assessment.assessment]++;
    topics.set(turn.question.topic, (topics.get(turn.question.topic) ?? 0) + 1);
  }
  const recentTopics = [...topics]
    .slice(-12)
    .map(([topic, questions]) => ({ topic, questions }));
  const manifest: ContextReport = {
    scope:
      "Only the supplied source excerpts are available to this request. Omitted source and history remain local; do not claim full-project understanding or exhaustive topic coverage. Ranges use original UTF-16 offsets [start,end). Recent history may contain explicitly marked field excerpts; aggregate coverage is counts, not semantic understanding.",
    sources,
    history: {
      total: turns.length,
      included: operation === "assessment" ? 1 : 0,
      omitted: turns.length - (operation === "assessment" ? 1 : 0),
      compacted: 0,
    },
  };
  const payload = {
    operation,
    config,
    files: [] as Excerpt[],
    history:
      operation === "assessment"
        ? ([{ ...latest!, answer }] as object[])
        : ([] as object[]),
    answer,
    direction,
    coverage: {
      assessments,
      topics: recentTopics,
      omittedTopics: topics.size - recentTopics.length,
    },
    contextManifest: manifest,
  };
  const encode = () => JSON.stringify(payload);
  const failBudget = () => {
    throw new Error(
      `The mandatory question, answer, settings or source manifest exceeds the ${limit.toLocaleString("en-US")}-character ${mode} context budget. Shorten the answer or direction, or narrow the selected files before retrying.`,
    );
  };
  if (encode().length > limit) failBudget();

  // Preserve every code unit of the current evidence for assessment. Never
  // replace that evidence with a summary or trim an answer to make it fit.
  if (operation === "assessment") {
    const file = files.find(
      (file) => file.path === latest!.question.sourcePath,
    );
    const start =
      latest!.sourceStartUtf16 ??
      file?.text.indexOf(latest!.question.quote) ??
      -1;
    if (!file || start < 0)
      throw new Error(
        "The current question's exact source quote is unavailable.",
      );
    if (
      latest!.sourceStartUtf16 === undefined &&
      file.text.indexOf(latest!.question.quote, start + 1) >= 0
    )
      throw new Error(
        "This legacy question has an ambiguous source quote with multiple occurrences. Regenerate the question in a new session before assessment.",
      );
    payload.files.push({
      path: file.path,
      text: latest!.question.quote,
      startUtf16: start,
      endUtf16: start + latest!.question.quote.length,
    });
    sources
      .find((source) => source.path === file.path)!
      .ranges.push([start, start + latest!.question.quote.length]);
    if (encode().length > limit) failBudget();
    const required = payload.files[0]!;
    const source = sources.find((source) => source.path === file.path)!;
    const cap = mode === "device" ? 3000 : 6000;
    // Nearby conditions can change the meaning of the cited branch. Give
    // surrounding evidence priority over optional older learning history.
    // Reserve two code units for outward surrogate-boundary adjustment.
    let extra = Math.max(
      0,
      Math.min(file.text.length, file.text.length <= cap ? cap : cap - 2) -
        required.text.length,
    );
    while (extra > 0) {
      let from = Math.max(
        0,
        Math.min(
          start - Math.floor(extra / 2),
          file.text.length - required.text.length - extra,
        ),
      );
      let end = Math.min(file.text.length, from + required.text.length + extra);
      if (from > 0 && /[\uDC00-\uDFFF]/u.test(file.text[from]!)) from--;
      if (end < file.text.length && /[\uDC00-\uDFFF]/u.test(file.text[end]!))
        end++;
      payload.files[0] = {
        path: file.path,
        text: file.text.slice(from, end),
        startUtf16: from,
        endUtf16: end,
      };
      source.ranges[0] = [from, end];
      if (encode().length <= limit) break;
      payload.files[0] = required;
      source.ranges[0] = [required.startUtf16, required.endUtf16];
      extra = Math.floor(extra / 2);
    }
  }

  const compact = (turn: Turn) => ({
    question: {
      topic: turn.question.topic,
      question: turn.question.question.slice(0, 420),
      sourcePath: turn.question.sourcePath,
      hypothetical: turn.question.hypothetical,
    },
    answer: turn.answer.slice(0, 600),
    ...(turn.assessment
      ? {
          assessment: {
            ...turn.assessment,
            feedback: turn.assessment.feedback.slice(0, 420),
            followUp: turn.assessment.followUp.slice(0, 180),
          },
        }
      : {}),
    source: turn.source,
    ...(turn.assessmentSource
      ? { assessmentSource: turn.assessmentSource }
      : {}),
    excerpted: true,
  });
  const oldTurns = operation === "assessment" ? turns.slice(0, -1) : turns;
  // Reserve room for source excerpts before adding recent history.
  const sourceReserve =
    operation !== "assessment"
      ? Math.min(3500, Math.max(0, limit - encode().length))
      : 0;
  const recent: object[] = [];
  for (const turn of oldTurns.slice(-(mode === "device" ? 3 : 6)).reverse()) {
    recent.unshift(compact(turn));
    payload.history =
      operation === "assessment"
        ? [...recent, { ...latest!, answer }]
        : [...recent];
    manifest.history.included++;
    manifest.history.omitted--;
    manifest.history.compacted++;
    if (encode().length > limit - sourceReserve) {
      recent.shift();
      payload.history =
        operation === "assessment"
          ? [...recent, { ...latest!, answer }]
          : [...recent];
      manifest.history.included--;
      manifest.history.omitted++;
      manifest.history.compacted--;
      break;
    }
  }

  if (operation !== "assessment") {
    const words = [
      ...new Set(
        `${config.goal} ${direction}`
          .toLowerCase()
          .match(/[\p{L}\p{N}_]{3,}/gu) ?? [],
      ),
    ].slice(0, 80);
    const ranked = files
      .map((file, index) => {
        const path = file.path.toLowerCase();
        const text = file.text.toLowerCase();
        const relevance = words.reduce(
          (score, word) =>
            score + (path.includes(word) ? 4 : text.includes(word) ? 1 : 0),
          0,
        );
        return { file, index, relevance, questions: sources[index]!.questions };
      })
      .sort(
        (a, b) =>
          a.questions - b.questions ||
          b.relevance - a.relevance ||
          ((a.index - turns.length + files.length) % files.length) -
            ((b.index - turns.length + files.length) % files.length),
      );
    for (const { file, index, questions } of ranked.slice(
      0,
      mode === "device" ? 2 : 8,
    )) {
      let size = Math.min(file.text.length, mode === "device" ? 3000 : 6000);
      // Advance from the durable count, not indexOf(the last quote): a short
      // repeated quote can occur at the same early position on every turn.
      let start = (questions % Math.ceil(file.text.length / size)) * size;
      if (questions === 0) {
        const match = words
          .map((word) => file.text.toLowerCase().indexOf(word))
          .filter((offset) => offset >= 0)
          .sort((a, b) => a - b)[0];
        if (match !== undefined) start = Math.max(0, match - 200);
      }
      start = Math.min(start, Math.max(0, file.text.length - size));
      // Keep boundaries out of surrogate pairs; offsets refer to the original
      // string and are never recomputed from normalized model text.
      if (start > 0 && /[\uDC00-\uDFFF]/u.test(file.text[start]!)) start--;
      while (size >= 1) {
        let end = Math.min(file.text.length, start + size);
        if (end < file.text.length && /[\uDC00-\uDFFF]/u.test(file.text[end]!))
          end--;
        if (end <= start) break;
        payload.files.push({
          path: file.path,
          text: file.text.slice(start, end),
          startUtf16: start,
          endUtf16: end,
        });
        sources[index]!.ranges.push([start, end]);
        if (encode().length <= limit) break;
        payload.files.pop();
        sources[index]!.ranges.pop();
        size = Math.floor(size / 2);
      }
    }
    if (!payload.files.length) failBudget();
  }
  const result = encode();
  if (result.length > limit) failBudget();
  return result;
}

export function contextReport(payload: string): ContextReport {
  return JSON.parse(payload).contextManifest as ContextReport;
}

export function describeContext(payload: string): string {
  const report = contextReport(payload);
  const included = report.sources.filter(
    (source) => source.ranges.length > 0,
  ).length;
  const chars = report.sources.reduce(
    (sum, source) =>
      sum + source.ranges.reduce((n, [start, end]) => n + end - start, 0),
    0,
  );
  const total = report.sources.reduce((sum, source) => sum + source.chars, 0);
  return `AI context: ${included} of ${report.sources.length} selected files, ${chars.toLocaleString("en-US")} of ${total.toLocaleString("en-US")} source characters; ${report.history.included} of ${report.history.total} turns included (${report.history.compacted} compacted, ${report.history.omitted} omitted). Coverage counts summarize all local turns. Full source and history remain saved locally. This is excerpt-based coaching, not full-project understanding.`;
}
