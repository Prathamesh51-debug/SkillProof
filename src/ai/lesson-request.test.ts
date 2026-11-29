import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InferenceMode, InferenceSource } from "firebase/ai";
import { projectTutorRequest } from "./firebase";

const provider = vi.hoisted(() => ({
  initialize: vi.fn(async () => {}),
  generate: vi.fn(),
  models: [] as Array<{
    mode: unknown;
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

  it("sends the unchanged approved cloud payload and unwraps its JSON envelope", async () => {
    provider.generate.mockResolvedValue({
      response: {
        inferenceSource: InferenceSource.IN_CLOUD,
        text: () => JSON.stringify({ json: raw }),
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
          text: () => JSON.stringify({ json: raw }),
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
