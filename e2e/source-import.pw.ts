import { expect, test } from "playwright/test";

test("opens a learning session from the bundled demo without a file picker", async ({
  page,
}) => {
  let transmitted = false;
  await page.route("**/*", (route) => {
    if (new URL(route.request().url()).hostname === "127.0.0.1")
      return route.continue();
    const body = route.request().postData();
    if (body?.includes("def choose_route")) transmitted = true;
    return route.abort();
  });
  let openedPicker = false;
  page.on("filechooser", () => {
    openedPicker = true;
  });

  await page.goto("/");
  await page.getByRole("button", { name: "Try demo project" }).click();
  await expect(
    page.getByRole("checkbox", { name: "support_workflow.py", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("button", { name: "Preview support_workflow.py" })
    .click();
  await expect(
    page.getByRole("region", {
      name: "Preview of support_workflow.py",
      exact: true,
    }),
  ).toContainText("return NODES[route](ticket)");
  await page.getByRole("button", { name: "Create learning session" }).click();
  await expect(page.getByText(/Learning session saved/)).toBeVisible();
  expect(openedPicker).toBe(false);
  expect(transmitted).toBe(false);
});

test("groups nested source paths and fits long names on a narrow screen", async ({
  page,
}) => {
  const folder = "repo/src/workflows";
  const fileName = "long_workflow_module".repeat(7) + ".py";
  const path = folder + "/" + fileName;
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/#/tutor");
  await expect(page.getByLabel("Choose project folder")).toBeVisible();
  await page.evaluate(
    ({ fileName, path }) => {
      const transfer = new DataTransfer();
      for (const [name, relativePath] of [
        [fileName, path],
        ["routes.py", "repo/src/routes.py"],
      ] as const) {
        const file = new File(
          ["def choose_route():\n    return 'verify'\n"],
          name,
        );
        Object.defineProperty(file, "webkitRelativePath", {
          value: relativePath,
        });
        transfer.items.add(file);
      }
      const input = document.querySelector<HTMLInputElement>(
        "input[webkitdirectory]",
      )!;
      input.files = transfer.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    { fileName, path },
  );

  const workflows = page.getByRole("group", { name: folder, exact: true });
  const included = workflows.getByRole("checkbox", { name: path, exact: true });
  await expect(included).toBeChecked();
  await expect(
    page
      .getByRole("group", { name: "repo/src", exact: true })
      .getByRole("checkbox", { name: "repo/src/routes.py", exact: true }),
  ).toBeChecked();
  await included.focus();
  await page.keyboard.press("Space");
  await expect(included).not.toBeChecked();
  await workflows.getByRole("button", { name: "Preview " + path }).click();
  await expect(
    page.getByRole("region", { name: "Preview of " + path, exact: true }),
  ).toContainText("def choose_route():");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
