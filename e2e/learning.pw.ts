import { test, expect } from "playwright/test";

test("completes practice and transfer, preserves history and gates retention", async ({
  page,
}) => {
  await page.goto("/#/projects");
  await page.getByRole("button", { name: "Start The shopping cart" }).click();
  await page
    .getByLabel("Your explanation")
    .fill(
      "The original reducer adds the unit price once for each item and ignores quantity entirely.",
    );
  await page.getByRole("radio", { name: "500", exact: true }).check();
  await page
    .getByLabel("Your JavaScript")
    .fill(
      "function solve(i) { return i.items.reduce((s,x) => s + Math.round(x.priceCents * x.qty * (x.eligible ? 1-i.discountPercent/100 : 1)), 0); }",
    );
  await page.getByRole("button", { name: "Run checks", exact: true }).click();
  await expect(
    page.getByText("6 of 6 checks passed", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Start independent challenge" })
    .click();
  await expect(
    page.getByText("A different coupon rule", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Get a device hint" }),
  ).toHaveCount(0);
  await page
    .getByLabel("Your JavaScript")
    .fill(
      "function solve(i) { return i.subtotalCents >= i.minimumCents ? Math.max(0,i.subtotalCents-i.couponCents) : i.subtotalCents; }",
    );
  await page.getByRole("button", { name: "Run checks", exact: true }).click();
  await expect(
    page.getByText("6 of 6 checks passed", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Schedule retention check" }).click();
  await expect(
    page.getByRole("heading", { name: "Come back with fresh eyes" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Come back with fresh eyes" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Progress", exact: true }).click();
  await expect(
    page.getByText("Independent challenge passed", { exact: true }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download learning report" }).click();
  expect((await download).suggestedFilename()).toBe(
    "skillproof-learning-report.md",
  );
});

test("does not display old passing results after an edit", async ({ page }) => {
  await page.goto("/#/projects");
  await page
    .getByRole("button", { name: "Start The orders dashboard" })
    .click();
  await page
    .getByLabel("Your JavaScript")
    .fill(
      "function solve(i) { return i.orders.filter(o=>o.status==='paid').reduce((s,o)=>s+o.cents,0); }",
    );
  await page.getByRole("button", { name: "Run checks", exact: true }).click();
  await expect(
    page.getByText("6 of 6 checks passed", { exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Your JavaScript")
    .fill("function solve() { return 0; }");
  await expect(
    page.getByText("6 of 6 checks passed", { exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.reload();
  await expect(page.getByLabel("Your JavaScript")).toHaveValue(
    "function solve() { return 0; }",
  );
});

test("explains what still blocks the independent challenge", async ({
  page,
}) => {
  await page.goto("/#/projects");
  await page.getByRole("button", { name: "Start The shopping cart" }).click();
  await page
    .getByLabel("Your JavaScript")
    .fill(
      "function solve(i) { return i.items.reduce((s,x) => s + Math.round(x.priceCents * x.qty * (x.eligible ? 1-i.discountPercent/100 : 1)), 0); }",
    );
  await page.getByRole("button", { name: "Run checks", exact: true }).click();
  await expect(
    page.getByText("6 of 6 checks passed", { exact: true }),
  ).toBeVisible();

  const start = page.getByRole("button", {
    name: "Start independent challenge",
  });
  await expect(start).toBeDisabled();
  await expect(
    page.getByText(
      "Write at least 30 characters explaining the original code.",
    ),
  ).toBeVisible();
  await expect(
    page.getByText("Select the original code’s correct output."),
  ).toBeVisible();

  await page
    .getByLabel("Your explanation")
    .fill(
      "The original reducer adds each unit price once and ignores the item quantity.",
    );
  await page.getByRole("radio", { name: "500", exact: true }).check();
  await expect(start).toBeEnabled();
  await start.click();
  await expect(
    page.getByText("A different coupon rule", { exact: true }),
  ).toBeVisible();
});

test("preserves edits across internal navigation and keeps the skip link on the project", async ({
  page,
}) => {
  await page.goto("/#/projects");
  await page.getByRole("button", { name: "Start The shopping cart" }).click();
  await page
    .getByLabel("Your JavaScript")
    .fill("function solve() { return 123; }");
  await page
    .getByLabel("Your explanation")
    .fill("A draft that should survive a trip to settings.");
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Settings", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Practice projects", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Continue The shopping cart" })
    .click();
  await expect(page.getByLabel("Your JavaScript")).toHaveValue(
    "function solve() { return 123; }",
  );
  await expect(page.getByLabel("Your explanation")).toHaveValue(
    "A draft that should survive a trip to settings.",
  );
  await page.getByRole("link", { name: "Skip to main content" }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/project\/cart$/);
  await expect(page.locator("#main")).toBeFocused();
});
