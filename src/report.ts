import { projectById } from "./curriculum";
import { retentionDue, type Session } from "./domain";

export function learningReport(sessions: Session[], now = Date.now()): string {
  const lines = [
    "# SkillProof learning record",
    "",
    `Exported ${new Date(now).toISOString()}`,
    "",
    "This is a local, self-directed practice record. Test passes describe these authored cases, not general mastery, employment readiness or a proctored assessment. Explanations are self-reported. External help cannot be detected. AI advice is not a correctness certificate.",
    "",
  ];
  for (const s of sessions) {
    lines.push(
      `## ${projectById(s.id).title}`,
      "",
      `Stage: ${s.stage}. Practice help events: ${s.help.length}.`,
      "",
    );
    if (s.predictions.length)
      lines.push(
        `Initial prediction: ${s.predictions[0]!.correct ? "correct" : "incorrect"}. Checked predictions: ${s.predictions.length}. Later corrections do not erase the initial outcome.`,
        "",
      );
    for (const r of s.runs)
      lines.push(
        `- ${r.stage}, revision ${r.revision}, ${new Date(r.at).toISOString()}: ${r.results.filter((c) => c.passed).length}/${r.results.length} checks, ${Math.round(r.elapsedMs)} ms. ${r.stage === "practice" ? "Practice; assistance may have been used." : "In-app coaching disabled; external help not verified."}`,
      );
    if (retentionDue(s))
      lines.push(
        "",
        `Retention opens: ${new Date(retentionDue(s)!).toISOString()}. A waiting period alone is not evidence of learning.`,
      );
    lines.push("");
  }
  return lines.join("\n");
}
export function download(name: string, content: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
