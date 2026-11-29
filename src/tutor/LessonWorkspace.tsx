import { useRef, useState } from "react";
import {
  teachingStages,
  type Lesson,
  type SavedLesson,
  type TeachingStage,
} from "./lessons";
import type { SourceFile } from "./model";
import { sourceLineNumber, SourceViewer } from "./SourceViewer";

const stages: Record<TeachingStage, { label: string; description: string }> = {
  overview: {
    label: "Project overview",
    description: "Get a map of what the code does and where to start reading.",
  },
  flow: {
    label: "Feature flow",
    description:
      "Follow one feature from its input through the code to its result.",
  },
  code: {
    label: "Code details",
    description: "Walk through the important lines, conditions and edge cases.",
  },
};

export function teachingStageLabel(stage: TeachingStage) {
  return stages[stage].label;
}

export function lessonDirection(stage: TeachingStage, focus: string) {
  return `Teaching stage: ${stages[stage].label.toLowerCase()}\n${stages[stage].description}${focus.trim() ? `\nLearner focus:\n${focus.trim()}` : ""}`;
}

export function LessonWorkspace({
  stage,
  lessons,
  files,
  busy,
  canGenerate,
  focus,
  onStage,
  onFocus,
  onGenerate,
}: {
  stage: TeachingStage;
  lessons: SavedLesson[];
  files: SourceFile[];
  busy: boolean;
  canGenerate: boolean;
  focus: string;
  onStage: (stage: TeachingStage) => void;
  onFocus: (focus: string) => void;
  onGenerate: () => void;
}) {
  const saved = lessons.findLast((lesson) => lesson.stage === stage);
  return (
    <>
      <div
        className="lesson-stage-list"
        role="group"
        aria-label="Teaching stage"
      >
        {teachingStages.map((item) => (
          <button
            key={item}
            aria-pressed={stage === item}
            onClick={() => onStage(item)}
          >
            {stages[item].label}
          </button>
        ))}
      </div>
      {saved ? (
        <LessonReader key={stage} saved={saved} files={files} />
      ) : (
        <p>
          {stages[stage].description} Lessons use the selected source excerpts.
        </p>
      )}
      <label>
        What should this lesson focus on? (optional)
        <input
          maxLength={1000}
          value={focus}
          disabled={busy}
          onChange={(e) => onFocus(e.target.value)}
          placeholder="Explain it more simply, or name a feature or file"
        />
      </label>
      <button className="primary" disabled={!canGenerate} onClick={onGenerate}>
        {saved ? "Regenerate lesson" : "Generate lesson"}
      </button>
    </>
  );
}

export function LessonReader({
  saved,
  files,
}: {
  saved: SavedLesson;
  files: SourceFile[];
}) {
  const [open, setOpen] = useState<{
    lesson: Lesson;
    evidence: Lesson["evidence"][number];
    file: SourceFile;
  }>();
  const trigger = useRef<HTMLButtonElement>(null);
  const { lesson } = saved;
  return (
    <article className="lesson-reader">
      <h3 data-tutor-result="lesson" tabIndex={-1}>
        {lesson.title}
      </h3>
      <p className="lesson-explanation">{lesson.explanation}</p>
      <p>
        Lesson mode: {saved.source === "ON_DEVICE" ? "device only" : "cloud"}
      </p>
      <details>
        <summary>Source coverage</summary>
        <p>{saved.contextSummary}</p>
      </details>
      <div className="lesson-evidence">
        <h4>Find it in the code</h4>
        <ul>
          {lesson.evidence.map((evidence, index) => {
            const file = files.find(
              (file) => file.path === evidence.sourcePath,
            );
            if (!file) return null;
            const line = sourceLineNumber(file.text, evidence.startUtf16);
            return (
              <li key={index}>
                <button
                  onClick={(event) => {
                    trigger.current = event.currentTarget;
                    setOpen({ lesson, evidence, file });
                  }}
                >
                  Open {file.path}, line {line}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {open?.lesson === lesson && (
        <SourceViewer
          file={open.file}
          evidence={open.evidence}
          onClose={() => {
            setOpen(undefined);
            trigger.current?.focus();
          }}
        />
      )}
      {lesson.unknowns.length > 0 && (
        <>
          <h4>What the source leaves open</h4>
          <ul>
            {lesson.unknowns.map((unknown, index) => (
              <li key={index}>{unknown}</li>
            ))}
          </ul>
        </>
      )}
    </article>
  );
}
