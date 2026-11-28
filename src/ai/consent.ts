import { z } from "zod";
import { currentRun, taskFor, type Session } from "../domain";
import { projectById } from "../curriculum";

export const coachingSchema = z.strictObject({
  observation: z.string().min(1).max(400),
  hint: z.string().min(1).max(600),
  question: z.string().min(1).max(300),
  focus: z.enum(["logic", "boundaries", "aggregation", "reasoning"]),
});
export type Coaching = z.infer<typeof coachingSchema>;
export function readCoaching(text: string): Coaching {
  if (text.length > 6000) throw new Error("Coaching response was too large.");
  return coachingSchema.parse(JSON.parse(text));
}
export function payloadFor(
  s: Session,
  draft = {
    code: s.code,
    explanation: s.explanation,
    prediction: s.prediction,
  },
): string {
  if (s.stage !== "practice")
    throw new Error("Coaching is disabled in independent stages.");
  const p = projectById(s.id);
  const t = taskFor(s);
  return JSON.stringify(
    {
      project: p.title,
      task: t.goal,
      originalCode: p.original,
      learnerCode: draft.code,
      explanation: draft.explanation,
      prediction: draft.prediction,
      currentChecks:
        s.code === draft.code
          ? (currentRun(s)?.results.map((r) => ({
              name: r.name,
              passed: r.passed,
            })) ?? [])
          : [],
    },
    null,
    2,
  );
}
export interface Grant {
  payload: string;
  signal: AbortSignal;
  revoke: () => void;
  recheck: () => void;
}
export function approvePayload(payload: string, current: () => string): Grant {
  const controller = new AbortController();
  return {
    payload,
    signal: controller.signal,
    revoke: () => controller.abort(),
    recheck: () => {
      if (controller.signal.aborted)
        throw new Error(
          "Approval revoked. Approve the current payload to try again.",
        );
      if (current() !== payload)
        throw new Error(
          "Code or context changed. Review and approve the current payload.",
        );
    },
  };
}
export async function dispatchApproved(
  grant: Grant,
  attest: () => Promise<unknown>,
  send: (payload: string, signal: AbortSignal) => Promise<string>,
  durableCheck: () => Promise<void> = async () => {},
): Promise<Coaching> {
  grant.recheck();
  await attest();
  grant.recheck();
  await durableCheck();
  grant.recheck();
  const text = await send(grant.payload, grant.signal);
  grant.recheck();
  await durableCheck();
  grant.recheck();
  return readCoaching(text);
}
