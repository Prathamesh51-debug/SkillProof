import { test, expect } from "playwright/test";

for (const width of [1440, 768, 390])
  test(`library and workbench fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /Make the skill yours/ }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/library-${width}.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "Start The shopping cart" }).click();
    await expect(page.getByLabel("Your JavaScript")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/workspace-${width}.png`,
      fullPage: true,
    });
    expect(errors).toEqual([]);
  });
