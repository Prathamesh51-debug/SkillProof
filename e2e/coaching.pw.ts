import { test, expect, type BrowserContext } from "playwright/test";

const coaching = {
  observation: "The reducer ignores quantity.",
  hint: "Trace one item with quantity three.",
  question: "Which properties belong in a line total?",
  focus: "aggregation",
};
async function fixtures(context: BrowserContext, hold?: Promise<void>) {
  const payloads: string[] = [];
  await context.addInitScript((result) => {
    const counter = window as typeof window & { deviceCreates: number };
    counter.deviceCreates = 0;
    Object.defineProperty(window, "LanguageModel", {
      configurable: true,
      value: {
        availability: async () => "available",
        create: async () => {
          counter.deviceCreates++;
          return { destroy() {}, prompt: async () => JSON.stringify(result) };
        },
      },
    });
  }, coaching);
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === "http://127.0.0.1:5197") return route.continue();
    if (
      url.hostname === "content-firebaseappcheck.googleapis.com" &&
      request.method() === "POST"
    )
      return route.fulfill({
        json: { token: "synthetic-app-check", ttl: "3600s" },
      });
    if (
      url.hostname === "firebasevertexai.googleapis.com" &&
      url.pathname.endsWith(":generateContent") &&
      request.method() === "POST"
    ) {
      payloads.push(request.postDataJSON().contents[0].parts[0].text);
      await hold;
      return route.fulfill({
        json: {
          candidates: [
            {
              content: {
                role: "model",
                parts: [{ text: JSON.stringify(coaching) }],
              },
              finishReason: "STOP",
            },
          ],
        },
      });
    }
    return route.abort();
  });
  return payloads;
}

test("uses real Firebase adapter modes with controlled responses and exact cloud disclosure", async ({
  page,
  context,
}) => {
  const payloads = await fixtures(context);
  await page.goto("/#/projects");
  await page.getByRole("button", { name: "Start The shopping cart" }).click();
  await page.getByRole("button", { name: "Get a device hint" }).click();
  await expect(page.getByText(/Firebase reported ON_DEVICE/)).toBeVisible();
  expect(payloads).toHaveLength(0);
  await page.getByRole("button", { name: "Review cloud payload" }).click();
  const payload = await page.getByLabel("Exact cloud payload").innerText();
  await expect(
    page.getByRole("button", { name: "Get cloud coaching" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Approve this payload" }).click();
  await page.getByRole("button", { name: "Get cloud coaching" }).click();
  await expect(page.getByText(/Firebase reported IN_CLOUD/)).toBeVisible();
  expect(payloads).toEqual([payload]);
  await page
    .getByLabel("Your JavaScript")
    .fill("function solve() { return 0; }");
  await expect(page.getByText(/Firebase reported IN_CLOUD/)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Get cloud coaching" }),
  ).toBeDisabled();
});

test("cancelling during IndexedDB preparation never starts the device model", async ({
  page,
  context,
}) => {
  await fixtures(context);
  await page.goto("/#/projects");
  await page.getByRole("button", { name: "Start The shopping cart" }).click();
  await page.evaluate(async () => {
    await new Promise<void>((resolve) => {
      const request = indexedDB.open("skillproof-v1");
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("sessions", "readwrite");
        const store = tx.objectStore("sessions");
        const loop = () => {
          const r = store.get("cart");
          r.onsuccess = () => {
            if (
              !(window as typeof window & { releasePreparation?: boolean })
                .releasePreparation
            )
              loop();
          };
        };
        tx.oncomplete = () => db.close();
        loop();
        resolve();
      };
    });
  });
  await page.getByRole("button", { name: "Get a device hint" }).click();
  await page.getByRole("button", { name: "Cancel coaching" }).click();
  await page.evaluate(() => {
    (
      window as typeof window & { releasePreparation?: boolean }
    ).releasePreparation = true;
  });
  await expect(
    page.getByRole("button", { name: "Get a device hint" }),
  ).toBeEnabled();
  expect(
    await page.evaluate(
      () => (window as typeof window & { deviceCreates: number }).deviceCreates,
    ),
  ).toBe(0);
});

test("revoking approval discards pending cloud coaching", async ({
  page,
  context,
}) => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const payloads = await fixtures(context, hold);
  await page.goto("/#/projects");
  await page.getByRole("button", { name: "Start The shopping cart" }).click();
  await page.getByRole("button", { name: "Review cloud payload" }).click();
  await page.getByRole("button", { name: "Approve this payload" }).click();
  await page.getByRole("button", { name: "Get cloud coaching" }).click();
  await expect.poll(() => payloads.length).toBe(1);
  await page.getByRole("button", { name: "Revoke approval" }).click();
  release();
  await expect(
    page.getByText(/Cloud coaching failed, was revoked/),
  ).toBeVisible();
  await expect(page.getByText(/Firebase reported IN_CLOUD/)).toHaveCount(0);
});

test("a cross-tab edit and revert cannot commit an old response", async ({
  page,
  context,
}) => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const payloads = await fixtures(context, hold);
  await page.goto("/#/projects");
  await page.getByRole("button", { name: "Start The shopping cart" }).click();
  const original = await page.getByLabel("Your JavaScript").inputValue();
  await page.getByRole("button", { name: "Review cloud payload" }).click();
  await page.getByRole("button", { name: "Approve this payload" }).click();
  await page.getByRole("button", { name: "Get cloud coaching" }).click();
  await expect.poll(() => payloads.length).toBe(1);
  const other = await context.newPage();
  await other.goto("/#/project/cart");
  await other
    .getByLabel("Your JavaScript")
    .fill("function solve() { return 99; }");
  await other.getByRole("button", { name: "Save draft", exact: true }).click();
  await other.getByLabel("Your JavaScript").fill(original);
  await other.getByRole("button", { name: "Save draft", exact: true }).click();
  release();
  await expect(
    page.getByText(/Cloud coaching failed, was revoked/),
  ).toBeVisible();
  await expect(page.getByText(/Firebase reported IN_CLOUD/)).toHaveCount(0);
  await other.close();
});
