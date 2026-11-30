import { test, expect } from "playwright/test";

test("learning workspace keeps secondary tools out of the active lesson", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Try demo project", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await expect(
    page.getByRole("radio", { name: "On this device", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("radio", { name: "Cloud with approval", exact: true })
    .check();
  await expect(
    page.getByText("Review each request before sending.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("complementary", { name: "Session tools" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Download tutor backup", exact: true }),
  ).not.toBeVisible();
  await page
    .getByRole("button", { name: "Generate lesson", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Exact cloud payload", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Exact cloud payload", exact: true }),
  ).not.toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Session history", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Generate lesson", exact: true }),
  ).not.toBeVisible();
  await page.getByRole("button", { name: "Learn", exact: true }).click();
  const dimensions = await page.locator(".tutor-primary").evaluate((e) => ({
    primary: e.getBoundingClientRect().width,
    parent: e.parentElement!.getBoundingClientRect().width,
  }));
  expect(dimensions.parent - dimensions.primary).toBeLessThan(3);
  await page.setViewportSize({ width: 390, height: 900 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.getByText("Backup and export", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Download tutor backup", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Import a different project", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Try demo project", exact: true }),
  ).toBeVisible();
});
