import { readVisibleSources } from "./import-helpers";
import { test, expect, type Page } from "playwright/test";

const lessonSource = "def route(state):\n    return state['next']\n";
const lessonQuote = "return state['next']";

async function openCloudLesson(page: Page) {
  await page.goto("/#/tutor");
  await page.getByLabel("Choose source files").setInputFiles({
    name: "graph.py",
    mimeType: "text/plain",
    buffer: Buffer.from(lessonSource),
  });
  await readVisibleSources(page);
  await page.getByRole("button", { name: "Create learning session" }).click();
  await page
    .getByRole("radio", { name: "Cloud with approval", exact: true })
    .check();
  await page.getByRole("button", { name: "Generate lesson" }).click();
}

async function changeSessionInOtherTab(page: Page) {
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("skillproof-project-tutor-v1");
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("studies", "readwrite");
        const table = tx.objectStore("studies");
        const all = table.getAll();
        all.onsuccess = () => {
          const study = all.result[0];
          table.put({
            ...study,
            version: study.version + 1,
            name: "Updated in another tab",
          });
        };
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  });
}

test("cloud lessons send the exact current preview and discard a cancelled result", async ({
  page,
  context,
}) => {
  const sent: string[] = [];
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const lessonTitle = "A trail through route";
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === "http://127.0.0.1:5197") return route.continue();
    if (
      url.hostname === "content-firebaseappcheck.googleapis.com" &&
      request.method() === "POST"
    )
      return route.fulfill({
        json: { token: "synthetic-attestation", ttl: "3600s" },
      });
    if (
      url.hostname === "firebasevertexai.googleapis.com" &&
      url.pathname.endsWith(":generateContent") &&
      request.method() === "POST"
    ) {
      const wire = request.postDataJSON();
      expect(
        Object.keys(wire.generationConfig.responseSchema.properties),
      ).toEqual(["title", "explanation", "evidence", "unknowns"]);
      sent.push(wire.contents[0].parts[0].text);
      if (sent.length === 1) await held;
      return route.fulfill({
        json: {
          candidates: [
            {
              content: {
                role: "model",
                parts: [
                  {
                    text: JSON.stringify({
                      title: lessonTitle,
                      explanation: "The function returns the next field.",
                      evidence: [
                        { sourcePath: "graph.py", quote: lessonQuote },
                      ],
                      unknowns: ["The caller was not provided."],
                    }),
                  },
                ],
              },
              finishReason: "STOP",
            },
          ],
        },
      });
    }
    return route.abort();
  });
  await openCloudLesson(page);
  const send = page.getByRole("button", { name: "Send approved request" });
  const approve = page.getByRole("button", { name: "Approve this payload" });
  const generate = page.getByRole("button", { name: "Generate lesson" });
  const focus = page.getByLabel("What should this lesson focus on?");
  expect(sent).toEqual([]);
  await approve.click();
  await focus.fill("Trace the return value");
  await expect(send).toHaveCount(0);
  await generate.click();
  await approve.click();
  await page.getByRole("button", { name: "Feature flow", exact: true }).click();
  await expect(send).toHaveCount(0);
  await generate.click();
  const preview = await page.locator(".tutor-payload").innerText();
  expect(JSON.parse(preview)).toMatchObject({
    operation: "lesson",
    files: [{ path: "graph.py", text: lessonSource }],
  });
  await approve.click();
  await send.click();
  await expect.poll(() => sent).toEqual([preview]);
  await page.getByRole("button", { name: "Cancel request" }).click();
  release();
  await expect(page.getByRole("heading", { name: lessonTitle })).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: /Resume My project/ }).click();
  await page.getByRole("button", { name: "Feature flow", exact: true }).click();
  await expect(page.getByRole("heading", { name: lessonTitle })).toHaveCount(0);
  await page
    .getByRole("radio", { name: "Cloud with approval", exact: true })
    .check();
  await generate.click();
  await approve.click();
  await send.click();
  await expect(page.getByRole("heading", { name: lessonTitle })).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Guided lesson", exact: true })
      .getByText("Lesson mode: cloud", { exact: true }),
  ).toBeVisible();
});

test("a cross-tab edit blocks dispatch of an already approved cloud lesson", async ({
  page,
  context,
}) => {
  let externalCalls = 0;
  await context.route("**/*", async (route) => {
    if (new URL(route.request().url()).origin === "http://127.0.0.1:5197")
      return route.continue();
    externalCalls++;
    return route.abort();
  });
  await openCloudLesson(page);
  await page.getByRole("button", { name: "Approve this payload" }).click();
  const second = await context.newPage();
  await second.goto("/#/tutor");
  await changeSessionInOtherTab(second);
  await page.getByRole("button", { name: "Send approved request" }).click();
  await expect(page.getByText(/changed in another tab/)).toBeVisible();
  expect(externalCalls).toBe(0);
});

test("a cross-tab edit blocks stale tutor dispatch and private-record export", async ({
  page,
  context,
}) => {
  let externalCalls = 0;
  await context.route("**/*", async (route) => {
    if (new URL(route.request().url()).origin === "http://127.0.0.1:5197")
      return route.continue();
    externalCalls++;
    return route.abort();
  });
  await page.goto("/#/tutor");
  await page.getByLabel("Choose source files").setInputFiles({
    name: "graph.py",
    mimeType: "text/plain",
    buffer: Buffer.from("def route(state):\n    return state['next']\n"),
  });
  await readVisibleSources(page);
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page
    .getByRole("radio", { name: "Cloud with approval", exact: true })
    .check();
  await page
    .getByRole("button", { name: "Generate first question", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Approve this payload", exact: true })
    .click();
  const second = await context.newPage();
  await second.goto("/#/tutor");
  await changeSessionInOtherTab(second);
  await page
    .getByRole("button", { name: "Send approved request", exact: true })
    .click();
  await expect(page.getByText(/changed in another tab/)).toBeVisible();
  expect(externalCalls).toBe(0);
  await page.getByText("Backup and export", { exact: true }).click();
  const downloads: string[] = [];
  page.on("download", (download) =>
    downloads.push(download.suggestedFilename()),
  );
  await page
    .getByRole("button", {
      name: "Download private learning record",
      exact: true,
    })
    .click();
  await expect(page.getByText(/changed in another tab/)).toBeVisible();
  await page.waitForTimeout(100);
  expect(downloads).toEqual([]);
});

test("mixed tutoring modes retain separate question and assessment provenance", async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    Object.defineProperty(window, "LanguageModel", {
      configurable: true,
      value: {
        availability: async () => "available",
        create: async () => ({
          destroy() {},
          prompt: async () =>
            JSON.stringify({
              outline: ["Routing"],
              topic: "Routing",
              question: "What does route return?",
              sourcePath: "graph.py",
              quote: "return state['next']",
              hypothetical: false,
            }),
        }),
      },
    });
  });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === "http://127.0.0.1:5197") return route.continue();
    if (url.hostname === "content-firebaseappcheck.googleapis.com")
      return route.fulfill({
        json: { token: "synthetic-attestation", ttl: "3600s" },
      });
    if (
      url.hostname === "firebasevertexai.googleapis.com" &&
      url.pathname.endsWith(":generateContent")
    )
      return route.fulfill({
        json: {
          candidates: [
            {
              content: {
                role: "model",
                parts: [
                  {
                    text: JSON.stringify({
                      feedback: "The explanation follows the selected source.",
                      assessment: "supported",
                      followUp: "Consider missing keys.",
                    }),
                  },
                ],
              },
              finishReason: "STOP",
            },
          ],
        },
      });
    return route.abort();
  });
  await page.goto("/#/tutor");
  await page.getByLabel("Choose source files").setInputFiles({
    name: "graph.py",
    mimeType: "text/plain",
    buffer: Buffer.from("def route(state):\n    return state['next']\n"),
  });
  await readVisibleSources(page);
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page
    .getByRole("button", { name: "Generate first question", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "What does route return?", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Your answer").fill("It returns the next field.");
  await page
    .getByRole("radio", { name: "Cloud with approval", exact: true })
    .check();
  await page
    .getByRole("button", { name: "Review my answer", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Approve this payload", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Send approved request", exact: true })
    .click();
  await expect(
    page
      .locator("article")
      .getByText("Assessment mode: cloud", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /Resume My project/ }).click();
  await expect(
    page
      .locator("article")
      .getByText("Question mode: device only", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator("article")
      .getByText("Assessment mode: cloud", { exact: true }),
  ).toBeVisible();
});

test("cloud tutor requires approval of current source and discards a revoked response", async ({
  page,
  context,
}) => {
  let calls = 0;
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === "http://127.0.0.1:5197") return route.continue();
    if (
      url.hostname === "content-firebaseappcheck.googleapis.com" &&
      request.method() === "POST"
    )
      return route.fulfill({
        json: { token: "synthetic-attestation", ttl: "3600s" },
      });
    if (
      url.hostname === "firebasevertexai.googleapis.com" &&
      url.pathname.endsWith(":generateContent")
    ) {
      calls++;
      await held;
      return route.fulfill({
        json: {
          candidates: [
            {
              content: {
                role: "model",
                parts: [
                  {
                    text: JSON.stringify({
                      outline: ["Routing"],
                      topic: "Routing",
                      question: "What does route return?",
                      sourcePath: "graph.py",
                      quote: "return state['next']",
                      hypothetical: false,
                    }),
                  },
                ],
              },
              finishReason: "STOP",
            },
          ],
        },
      });
    }
    return route.abort();
  });
  await page.goto("/#/tutor");
  await page.getByLabel("Choose source files").setInputFiles({
    name: "graph.py",
    mimeType: "text/plain",
    buffer: Buffer.from("def route(state):\n    return state['next']\n"),
  });
  await readVisibleSources(page);
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page
    .getByRole("radio", { name: "Cloud with approval", exact: true })
    .check();
  await page
    .getByRole("button", { name: "Generate first question", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Exact cloud payload", exact: true }),
  ).toBeVisible();
  expect(calls).toBe(0);
  await page
    .getByRole("button", { name: "Approve this payload", exact: true })
    .click();
  await page.getByText("Session settings", { exact: true }).click();
  await page.getByText("Practice settings", { exact: true }).click();
  await page
    .getByLabel("Guide the next question")
    .fill("Ask about missing keys");
  await expect(
    page.getByRole("button", { name: "Send approved request", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Generate first question", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Approve this payload", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Send approved request", exact: true })
    .click();
  await expect.poll(() => calls).toBe(1);
  await page
    .getByRole("button", { name: "Revoke approval", exact: true })
    .click();
  release();
  await expect(
    page.getByRole("heading", { name: "What does route return?", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: /Resume My project/ }).click();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Generate first question", exact: true }),
  ).toBeVisible();
});
