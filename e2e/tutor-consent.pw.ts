import { test, expect } from "playwright/test";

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
                      json: JSON.stringify({
                        outline: ["Routing"],
                        topic: "Routing",
                        question: "What does route return?",
                        sourcePath: "graph.py",
                        quote: "return state['next']",
                        hypothetical: false,
                      }),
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
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await page.getByLabel("AI mode").selectOption("cloud");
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
  await expect(
    page.getByRole("button", { name: "Generate first question", exact: true }),
  ).toBeVisible();
});
