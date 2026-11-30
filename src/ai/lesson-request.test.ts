import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InferenceMode, InferenceSource } from "firebase/ai";
import { projectTutorRequest } from "./firebase";
import { makePayload, readQuestion, readAssessment } from "../tutor/model";
import { readLesson } from "../tutor/lessons";

const provider = vi.hoisted(() => ({
  initialize: vi.fn(async () => {}),
  generate: vi.fn(),
  models: [] as Array<{
    mode: unknown;
    inCloudParams?: {
      systemInstruction: string;
      generationConfig: { responseMimeType: string; responseSchema: unknown };
    };
    onDeviceParams?: { promptOptions: { responseConstraint: unknown } };
  }>,
}));

vi.mock("firebase/ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/ai")>()),
  getAI: vi.fn(),
  getGenerativeModel: (
    _ai: unknown,
    params: (typeof provider.models)[number],
  ) => {
    provider.models.push(params);
    return {
      initializeDeviceModel: provider.initialize,
      generateContent: provider.generate,
    };
  },
}));
vi.mock("firebase/app-check", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/app-check")>()),
  initializeAppCheck: vi.fn(),
  getToken: vi.fn(async () => ({ token: "synthetic" })),
}));
vi.mock("./config", () => ({
  firebaseOptions: {
    apiKey: "synthetic",
    projectId: "demo-skillproof",
    appId: "demo-skillproof",
  },
  siteKey: "synthetic",
  firebaseConfigured: true,
  localDebug: false,
  cloudConfigured: true,
  cloudModel: "synthetic",
  textOnly: {},
}));

const lesson = {
  title: "Start at intake",
  explanation: "Intake verifies a ticket. The router selects billing.",
  evidence: [
    { sourcePath: "src/intake.ts", quote: "const verified = true;" },
    { sourcePath: "src/router.ts", quote: 'return "billing";' },
  ],
  unknowns: [],
};
const raw = JSON.stringify(lesson);
const payload = JSON.stringify({
  operation: "lesson",
  files: [
    { path: "src/intake.ts", text: "const verified = true;\n" },
    { path: "src/router.ts", text: 'return "billing";\n' },
  ],
  direction: "Overview",
});

beforeEach(() => {
  provider.generate.mockReset();
  provider.initialize.mockClear();
  vi.stubGlobal("navigator", { onLine: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Firebase lesson adapter with inference fixtures", () => {
  it("uses the exact quote alternatives from both excerpts in device-only mode", async () => {
    provider.generate.mockResolvedValue({
      response: { inferenceSource: InferenceSource.ON_DEVICE, text: () => raw },
    });
    await expect(
      projectTutorRequest(
        payload,
        "device",
        new AbortController().signal,
        () => {},
      ),
    ).resolves.toMatchObject({ raw, source: "ON_DEVICE" });
    const model = provider.models.at(-1);
    expect(model?.mode).toBe(InferenceMode.ONLY_ON_DEVICE);
    expect(
      model?.onDeviceParams?.promptOptions.responseConstraint,
    ).toMatchObject({
      properties: {
        title: { type: "string" },
        explanation: { type: "string" },
        evidence: {
          type: "array",
          items: {
            properties: {
              sourcePath: { enum: ["src/intake.ts", "src/router.ts"] },
              quote: { enum: ["const verified = true;", 'return "billing";'] },
            },
          },
        },
        unknowns: { type: "array", items: { type: "string" } },
      },
    });
    expect(provider.generate.mock.calls[0]?.[0]).toContain(payload);
  });

  it("sends the unchanged approved cloud payload and returns direct JSON", async () => {
    provider.generate.mockResolvedValue({
      response: {
        inferenceSource: InferenceSource.IN_CLOUD,
        text: () => raw,
      },
    });
    const controller = new AbortController();
    await expect(
      projectTutorRequest(payload, "cloud", controller.signal, () => {}),
    ).resolves.toMatchObject({ raw, source: "IN_CLOUD" });
    expect(provider.models.at(-1)?.mode).toBe(InferenceMode.ONLY_IN_CLOUD);
    expect(provider.generate).toHaveBeenCalledExactlyOnceWith(payload, {
      signal: controller.signal,
    });
  });

  it.each(["lesson", "question", "assessment"] as const)(
    "uses a direct typed cloud %s schema and preserves quoted and backslashed text",
    async (operation) => {
      const files = [
        { path: "src/path.ts", text: 'const path = "C:\\temp\\queue";\n' },
      ];
      const quote = files[0]!.text.trim();
      const question = {
        outline: ["Paths"],
        topic: "Paths",
        question: 'What does "path" contain after C:\\temp?',
        sourcePath: "src/path.ts",
        quote,
        hypothetical: false,
      };
      const feedback = {
        feedback: 'It preserves "quotes" and C:\\temp\\queue.',
        assessment: "supported" as const,
        followUp: "Consider escaping.",
      };
      const generated =
        operation === "lesson"
          ? {
              title: "A quoted path",
              explanation: 'The path "C:\\temp\\queue" is a literal.',
              evidence: [{ sourcePath: "src/path.ts", quote }],
              unknowns: ['What happens to "C:\\temp\\queue" downstream?'],
            }
          : operation === "question"
            ? question
            : feedback;
      const direct = JSON.stringify(generated);
      const turns =
        operation === "assessment"
          ? [
              {
                question,
                answer: "A literal path",
                source: "ON_DEVICE" as const,
                sourceStartUtf16: 0,
              },
            ]
          : [];
      const request = makePayload(
        files,
        {
          goal: "Read paths",
          count: 2,
          difficulty: "beginner",
          styles: "Explain",
        },
        turns,
        operation,
        "A literal path",
        "cloud",
      );
      provider.generate.mockResolvedValue({
        response: {
          inferenceSource: InferenceSource.IN_CLOUD,
          text: () => direct,
        },
      });
      const result = await projectTutorRequest(
        request,
        "cloud",
        new AbortController().signal,
        () => {},
      );
      expect(result.raw).toBe(direct);
      if (operation === "lesson")
        expect(readLesson(result.raw, files, request)).toMatchObject(generated);
      else if (operation === "question")
        expect(readQuestion(result.raw, files)).toEqual(generated);
      else expect(readAssessment(result.raw)).toEqual(generated);
      const model = provider.models.findLast((model) =>
        model.inCloudParams?.systemInstruction.startsWith(
          "You are a project-grounded",
        ),
      );
      const schema = JSON.parse(
        JSON.stringify(model?.inCloudParams?.generationConfig.responseSchema),
      );
      expect(model?.mode).toBe(InferenceMode.ONLY_IN_CLOUD);
      expect(model?.inCloudParams?.generationConfig.responseMimeType).toBe(
        "application/json",
      );
      expect(schema).toMatchObject({
        type: "object",
        required: Object.keys(generated),
      });
      expect(Object.keys(schema.properties)).toEqual(Object.keys(generated));
      if (operation === "lesson")
        expect(schema.properties.evidence).toMatchObject({
          type: "array",
          minItems: 1,
          maxItems: 6,
          items: {
            type: "object",
            properties: {
              sourcePath: { type: "string" },
              quote: { type: "string" },
            },
          },
        });
      if (operation === "question")
        expect(schema.properties.hypothetical.type).toBe("boolean");
      if (operation === "assessment")
        expect(schema.properties.assessment.enum).toEqual([
          "supported",
          "partial",
          "needs-practice",
          "uncertain",
        ]);
      expect(model?.inCloudParams?.systemInstruction).toContain(
        "as a JSON object directly",
      );
      expect(provider.generate).toHaveBeenCalledExactlyOnceWith(request, {
        signal: expect.any(AbortSignal),
      });
    },
  );

  it("rejects malformed cloud lesson JSON through the strict lesson validator without exposing its contents", async () => {
    const malformed = '{"title":"PRIVATE\\"BROKEN"';
    provider.generate.mockResolvedValue({
      response: {
        inferenceSource: InferenceSource.IN_CLOUD,
        text: () => malformed,
      },
    });
    const result = await projectTutorRequest(
      payload,
      "cloud",
      new AbortController().signal,
      () => {},
    );
    expect(() => readLesson(result.raw, [], payload)).toThrow(
      "The AI response was not valid JSON. Try again.",
    );
  });

  it("stops a stale device lesson before sending excerpts to inference", async () => {
    let checks = 0;
    await expect(
      projectTutorRequest(
        payload,
        "device",
        new AbortController().signal,
        () => {},
        async () => {
          if (++checks === 2) throw new Error("Study changed");
        },
      ),
    ).rejects.toThrow("Study changed");
    expect(provider.generate).not.toHaveBeenCalled();
  });

  it("discards an approved cloud lesson when the study changes during inference", async () => {
    let current = true;
    provider.generate.mockImplementation(async () => {
      current = false;
      return {
        response: {
          inferenceSource: InferenceSource.IN_CLOUD,
          text: () => raw,
        },
      };
    });

    await expect(
      projectTutorRequest(
        payload,
        "cloud",
        new AbortController().signal,
        () => {},
        async () => {
          if (!current) throw new Error("Study changed");
        },
      ),
    ).rejects.toThrow("Study changed");
  });

  it("rejects a cloud response to a device-only lesson request", async () => {
    provider.generate.mockResolvedValue({
      response: { inferenceSource: InferenceSource.IN_CLOUD, text: () => raw },
    });
    await expect(
      projectTutorRequest(
        payload,
        "device",
        new AbortController().signal,
        () => {},
      ),
    ).rejects.toThrow(/inference source/i);
  });
});
