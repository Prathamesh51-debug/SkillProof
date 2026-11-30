import { readVisibleSources } from "./import-helpers";
import { test, expect, type Page } from "playwright/test";

async function openSection(page: Page, name: string) {
  if (name === "Practice settings" || name === "Learning settings")
    await openSection(page, "Session settings");
  const summary = page.getByText(name, { exact: true });
  if ((await summary.locator("..").getAttribute("open")) === null)
    await summary.click();
}

test("learns from exact source lines before practice and resumes saved stages", async ({
  page,
  context,
}) => {
  const source =
    "# 🚦 Routing example\ndef route(state):\n    return state['next']  # selected field\n";
  const quote = "return state['next']";
  await context.addInitScript((quote) => {
    Object.defineProperty(window, "LanguageModel", {
      configurable: true,
      value: {
        availability: async () => "available",
        create: async () => ({
          destroy() {},
          prompt: async (input: unknown) => {
            const prompt = JSON.stringify(input);
            const counter = Number(sessionStorage.getItem("lesson-calls") ?? 0);
            sessionStorage.setItem("lesson-calls", String(counter + 1));
            if (prompt.includes('\\"operation\\":\\"question\\"')) {
              sessionStorage.setItem("lesson-practice-prompt", prompt);
              return JSON.stringify({
                outline: ["Routing"],
                topic: "Routing",
                question: "What does route return?",
                sourcePath: "graph.py",
                quote,
                hypothetical: false,
              });
            }
            const title = prompt.includes("Make this simpler")
              ? "A simpler return line explanation"
              : prompt.includes("Explain the return line")
                ? "Reading the return line"
                : prompt.includes("Teaching stage: feature flow")
                  ? "How a route is chosen"
                  : "A short map of the project";
            return JSON.stringify({
              title,
              explanation:
                "The route function reads the next field from its input.",
              evidence: [{ sourcePath: "graph.py", quote }],
              unknowns: ["The caller is outside the supplied source."],
            });
          },
        }),
      },
    });
  }, quote);
  await page.goto("/#/tutor");
  await page.getByLabel("Choose source files").setInputFiles({
    name: "graph.py",
    mimeType: "text/plain",
    buffer: Buffer.from(source),
  });
  await readVisibleSources(page);
  await page.getByRole("button", { name: "Create learning session" }).click();
  await expect(
    page.getByRole("button", { name: "Learn", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    await page.evaluate(() => sessionStorage.getItem("lesson-calls")),
  ).toBeNull();
  await page.getByRole("button", { name: "Generate lesson" }).click();
  await expect(
    page.getByRole("heading", { name: "A short map of the project" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Guided lesson", exact: true })
      .getByText("Lesson mode: device only", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Guided lesson", exact: true })
      .getByText("The caller is outside the supplied source.", { exact: true }),
  ).toBeVisible();
  const citation = page
    .getByRole("region", { name: "Guided lesson", exact: true })
    .getByRole("button", { name: /Open graph\.py, line 3/ });
  await citation.focus();
  await citation.press("Enter");
  const viewer = page.getByRole("region", { name: "Original source" });
  await expect(viewer).toBeFocused();
  await expect(viewer.getByText("# 🚦 Routing example")).toBeVisible();
  await expect(viewer.locator("mark")).toHaveText(quote);
  await expect(
    viewer.getByText("# selected field", { exact: false }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/guided-lesson-desktop.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Use dark mode" }).click();
  await page.screenshot({
    path: "test-results/guided-lesson-dark-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/guided-lesson-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "Close source" }).click();
  await expect(citation).toBeFocused();

  await page.getByRole("button", { name: "Feature flow", exact: true }).click();
  await page.getByRole("button", { name: "Generate lesson" }).click();
  await expect(
    page.getByRole("heading", { name: "How a route is chosen" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Code details", exact: true }).click();
  await page
    .getByLabel("What should this lesson focus on?")
    .fill("Explain the return line");
  await page.getByRole("button", { name: "Generate lesson" }).click();
  await expect(
    page.getByRole("heading", { name: "Reading the return line" }),
  ).toBeVisible();
  await page
    .getByLabel("What should this lesson focus on?")
    .fill("Make this simpler");
  await page
    .getByRole("button", { name: "Regenerate lesson", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "A simpler return line explanation" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  await page
    .getByText("Code details · Reading the return line", { exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Reading the return line" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page.getByRole("button", { name: "Generate first question" }).click();
  await expect(
    page.getByRole("heading", { name: "What does route return?" }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => sessionStorage.getItem("lesson-practice-prompt")),
  ).toContain("Code details — A simpler return line explanation");

  await page.reload();
  await page.getByRole("button", { name: /Resume My project/ }).click();
  await expect(
    page.getByRole("heading", { name: "A simpler return line explanation" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Project overview", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "A short map of the project" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "What does route return?" }),
  ).toBeVisible();
});

test("restoring a tutor backup resets the mounted session and refreshes saved sessions", async ({
  page,
}) => {
  await page.goto("/#/tutor");
  await page.getByLabel("Choose source files").setInputFiles({
    name: "graph.py",
    mimeType: "text/plain",
    buffer: Buffer.from("def route(state):\n    return state['next']\n"),
  });
  await readVisibleSources(page);
  await page.getByLabel("Project name").fill("Backed up project");
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Backed up project · current session" }),
  ).toBeVisible();
  await openSection(page, "Backup and export");
  const exported = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download tutor backup", exact: true })
    .click();
  const stream = await (await exported).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  await openSection(page, "Learning settings");
  await page.getByLabel("Project name").fill("Temporary session");
  await page
    .getByRole("button", {
      name: "Start another session with these settings",
      exact: true,
    })
    .click();
  await page
    .getByRole("radio", { name: "Cloud with approval", exact: true })
    .check();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await page
    .getByRole("button", { name: "Generate first question", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Approve this payload", exact: true })
    .click();
  await openSection(page, "Backup and export");
  await page
    .getByLabel("Choose a project tutor JSON backup (maximum 32 MB)")
    .setInputFiles({
      name: "tutor-backup.json",
      mimeType: "application/json",
      buffer: Buffer.concat(chunks),
    });
  await page
    .getByRole("checkbox", { name: /I understand restoring replaces/ })
    .check();
  await page
    .getByRole("button", {
      name: "Replace tutor sessions from backup",
      exact: true,
    })
    .click();
  await expect(page.getByLabel("Choose source files")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send approved request", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /Resume Temporary session/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: /Resume Backed up project/ }).click();
  await expect(
    page.getByRole("heading", {
      name: "Backed up project · current session",
      exact: true,
    }),
  ).toBeVisible();
});

test("filters 13,299 project files before reading source contents", async ({
  page,
}) => {
  await page.goto("/#/tutor");
  await expect(page.getByLabel("Choose project folder")).toBeVisible();
  await page.evaluate(() => {
    const original = File.prototype.text;
    const state = window as typeof window & { sourceReads: number };
    state.sourceReads = 0;
    File.prototype.text = function () {
      if (this.name.startsWith("dep"))
        throw new Error("Dependency contents must never be read");
      state.sourceReads++;
      return original.call(this);
    };
    const transfer = new DataTransfer();
    for (let i = 0; i < 13299; i++) {
      const dependency = i < 13200;
      const f = new File(
        [dependency ? "excluded dependency" : "print('source')"],
        dependency ? `dep${i}.js` : `source${i}.py`,
        { type: "text/plain" },
      );
      Object.defineProperty(f, "webkitRelativePath", {
        value: dependency
          ? `repo/node_modules/pkg${i}/index.js`
          : `repo/src/source${i}.py`,
      });
      transfer.items.add(f);
    }
    const input = document.querySelector<HTMLInputElement>(
      "input[webkitdirectory]",
    )!;
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(
    page
      .getByRole("region", { name: "Source selection before reading" })
      .locator("input:checked"),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Select visible files", exact: true })
    .click();
  await page.getByRole("button", { name: "Next files", exact: true }).click();
  await readVisibleSources(page);
  await expect(page.getByText(/99 source files read/)).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as typeof window & { sourceReads: number }).sourceReads,
    ),
  ).toBe(99);
});

test("large source projects can be narrowed before any file is read", async ({
  page,
}) => {
  await page.goto("/#/tutor");
  await expect(page.getByLabel("Choose project folder")).toBeVisible();
  await page.evaluate(() => {
    const original = File.prototype.text;
    const state = window as typeof window & { sourceReads: number };
    state.sourceReads = 0;
    File.prototype.text = function () {
      state.sourceReads++;
      return original.call(this);
    };
    const transfer = new DataTransfer();
    for (let i = 0; i < 300; i++) {
      const f = new File(["x".repeat(2000)], `module${i}.py`);
      Object.defineProperty(f, "webkitRelativePath", {
        value: `repo/src/module${i}.py`,
      });
      transfer.items.add(f);
    }
    const input = document.querySelector<HTMLInputElement>(
      "input[webkitdirectory]",
    )!;
    input.files = transfer.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await expect(
    page.getByRole("heading", {
      name: "Choose the source to read",
      exact: true,
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as typeof window & { sourceReads: number }).sourceReads,
    ),
  ).toBe(0);
  await page
    .getByRole("button", { name: "Clear source selection", exact: true })
    .click();
  await page.getByLabel("Filter source paths").fill("module299.py");
  await page
    .getByRole("button", { name: "Select visible files", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Read selected source files", exact: true })
    .click();
  await expect(page.getByText(/1 source files read/)).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as typeof window & { sourceReads: number }).sourceReads,
    ),
  ).toBe(1);
  await page
    .getByRole("button", { name: "Clear source selection", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Create learning session", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Choose source files").setInputFiles([
    {
      name: "large.py",
      mimeType: "text/plain",
      buffer: Buffer.from("x".repeat(50000)),
    },
    {
      name: "small.py",
      mimeType: "text/plain",
      buffer: Buffer.from("print('small')"),
    },
  ]);
  await page
    .getByRole("region", { name: "Source selection before reading" })
    .getByRole("checkbox", { name: /^small.py/ })
    .check();
  await expect(
    page.getByRole("button", {
      name: "Read selected source files",
      exact: true,
    }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Read selected source files", exact: true })
    .click();
  await expect(page.getByText(/1 source files read/)).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as typeof window & { sourceReads: number }).sourceReads,
    ),
  ).toBe(2);
});

test("leaving during session creation does not commit a cancelled project", async ({
  page,
}) => {
  await page.goto("/#/tutor");
  await page.getByLabel("Choose source files").setInputFiles({
    name: "graph.py",
    mimeType: "text/plain",
    buffer: Buffer.from("def route(state):\n    return state['next']\n"),
  });
  await readVisibleSources(page);
  await page.evaluate(async () => {
    await new Promise<void>((resolve) => {
      const r = indexedDB.open("skillproof-project-tutor-v1");
      r.onsuccess = () => {
        const db = r.result;
        const tx = db.transaction("studies", "readwrite");
        const table = tx.objectStore("studies");
        const loop = () => {
          table.count().onsuccess = () => {
            if (
              !(window as typeof window & { releaseTutor?: boolean })
                .releaseTutor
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
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Practice projects", exact: true })
    .click();
  const saved = await page.evaluate(async () => {
    (window as typeof window & { releaseTutor?: boolean }).releaseTutor = true;
    return new Promise<number>((resolve) => {
      const r = indexedDB.open("skillproof-project-tutor-v1");
      r.onsuccess = () => {
        const db = r.result;
        const tx = db.transaction("studies");
        const count = tx.objectStore("studies").count();
        count.onsuccess = () => resolve(count.result);
        tx.oncomplete = () => db.close();
      };
    });
  });
  expect(saved).toBe(0);
});

test("imports a real project snapshot and adapts a saved tutoring session", async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    Object.defineProperty(window, "LanguageModel", {
      value: {
        availability: async () => "available",
        create: async () => ({
          destroy() {},
          prompt: async () => {
            const requests =
              Number(sessionStorage.getItem("fixture-tutor-requests") ?? 0) + 1;
            sessionStorage.setItem("fixture-tutor-requests", String(requests));
            const result =
              requests === 2
                ? {
                    feedback:
                      "Your explanation correctly follows the next field.",
                    assessment: "supported",
                    followUp: "Consider a missing next field.",
                  }
                : {
                    outline: ["State routing", "Missing keys"],
                    topic: "State routing",
                    question:
                      requests === 1
                        ? "What does route return from state?"
                        : "What if the next key is missing?",
                    sourcePath: "graph.py",
                    quote: "def route(state):\n    return state['next']",
                    hypothetical: requests > 1,
                  };
            // Reproduce the device model's literal-newline JSON string bug.
            return JSON.stringify(result).replaceAll("\\n", "\n");
          },
        }),
      },
      configurable: true,
    });
  });
  await page.goto("/#/tutor");
  await page.getByLabel("Choose source files").setInputFiles({
    name: "graph.py",
    mimeType: "text/plain",
    buffer: Buffer.from("def route(state):\n    return state['next']\n"),
  });
  await readVisibleSources(page);
  await page
    .getByLabel("Learning goal")
    .fill(
      "Ask about the whole LangGraph project and twist the routing examples",
    );
  await openSection(page, "Question preferences");
  await page.getByLabel("Number of questions").fill("45");
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await page.getByRole("button", { name: "Practice", exact: true }).click();
  await openSection(page, "Practice settings");
  await page
    .getByLabel("Learning outline (editable)")
    .fill("My chosen routing focus");
  await page
    .getByRole("button", { name: "Generate first question", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "What does route return from state?",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Learning outline (editable)")).toHaveValue(
    "My chosen routing focus",
  );
  await page
    .getByLabel("Your answer")
    .fill("It returns the value associated with the next key in state.");
  await page
    .getByRole("button", { name: "Review my answer", exact: true })
    .click();
  await expect(
    page
      .locator("article")
      .getByText("Your explanation correctly follows the next field.", {
        exact: true,
      }),
  ).toBeVisible();
  await page
    .getByLabel("Your answer")
    .fill("A different answer that has not been assessed.");
  await expect(
    page.getByRole("heading", {
      name: "AI assessment: supported",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Generate next question", exact: true }),
  ).toBeDisabled();
  await page
    .getByLabel("Your answer")
    .fill("It returns the value associated with the next key in state.");
  await page.reload();
  await page.getByRole("button", { name: /Resume My project/ }).click();
  await expect(
    page
      .locator("article")
      .getByText("Your explanation correctly follows the next field.", {
        exact: true,
      }),
  ).toBeVisible();
  await expect(
    page.getByText("Question 1 of 45", { exact: true }),
  ).toBeVisible();
  await openSection(page, "Practice settings");
  await page
    .getByLabel("Guide the next question")
    .fill("Twist the missing-key scenario");
  await page
    .getByRole("button", { name: "Generate next question", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "What if the next key is missing?",
      exact: true,
    }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/project-tutor-mobile.png",
    fullPage: true,
  });
});

test("protects unsaved tutor answers on route changes, refresh and local session changes", async ({
  page,
}) => {
  await page.goto("/#/tutor");
  await page
    .getByRole("button", { name: "Try demo project", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await expect(page.getByText(/Learning session saved/)).toBeVisible();
  await page.evaluate(async () => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("skillproof-project-tutor-v1");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction("studies", "readwrite");
        const table = tx.objectStore("studies");
        const all = table.getAll();
        all.onsuccess = () => {
          const study = all.result[0];
          table.put({
            ...study,
            version: study.version + 1,
            turns: [
              {
                question: {
                  outline: ["Verification"],
                  topic: "Verification",
                  question: "Why is verification checked first?",
                  sourcePath: "support_workflow.py",
                  quote: 'if not ticket["verified"]:',
                  hypothetical: false,
                },
                answer: "",
                source: "ON_DEVICE",
                sourceStartUtf16: study.files[0].text.indexOf(
                  'if not ticket["verified"]:',
                ),
              },
            ],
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
  await page.reload();
  await page.getByRole("button", { name: /Resume My project/ }).click();
  const answer = page.getByLabel("Your answer");
  await answer.fill("My unsaved explanation");
  page.once("dialog", async (dialog) => {
    expect(dialog.type()).toBe("confirm");
    await dialog.dismiss();
  });
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(answer).toHaveValue("My unsaved explanation");
  await expect(page).toHaveURL(/#\/tutor$/);
  await Promise.all([
    page.waitForEvent("dialog").then(async (dialog) => {
      expect(dialog.type()).toBe("beforeunload");
      await dialog.dismiss();
    }),
    page.evaluate(() => window.location.reload()),
  ]);
  await expect(answer).toHaveValue("My unsaved explanation");
  page.once("dialog", async (dialog) => {
    expect(dialog.type()).toBe("confirm");
    await dialog.dismiss();
  });
  await page
    .getByRole("button", { name: "Import a different project", exact: true })
    .click();
  await expect(answer).toHaveValue("My unsaved explanation");
  await page
    .getByRole("button", { name: "Skip this question", exact: true })
    .click();
  await expect(answer).toHaveValue("[Skipped]");
  let unexpectedDialog = false;
  page.on("dialog", async (dialog) => {
    unexpectedDialog = true;
    await dialog.dismiss();
  });
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/#\/settings$/);
  expect(unexpectedDialog).toBe(false);
  await page.getByRole("link", { name: "Learn my code", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Resume My project/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Resume My project/ }).click();
  await openSection(page, "Backup and export");
  await page
    .getByRole("button", { name: "Import a different project", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Try demo project" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/#\/settings$/);
  expect(unexpectedDialog).toBe(false);
});
