import type { Page } from "playwright/test";

/** Explicit user actions: discovering a folder never selects or reads it. */
export async function readVisibleSources(page: Page) {
  await page
    .getByRole("button", { name: "Select visible files", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Read selected source files", exact: true })
    .click();
}
