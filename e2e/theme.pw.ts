import { test, expect } from "playwright/test";

test("follows system appearance until a choice is saved, across routes and reloads", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Use light mode" }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Use dark mode" }).click();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(
    page.getByRole("button", { name: "Use light mode" }),
  ).toBeVisible();
});

test("appearance still works when local storage is unavailable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("button", { name: "Use dark mode" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("button", { name: "Use light mode" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Find a path through unfamiliar code.",
      exact: true,
    }),
  ).toBeVisible();
});

for (const width of [390, 1440])
  test(`dark appearance is readable and fits core screens at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 1000 });
    await page.emulateMedia({ colorScheme: "dark" });
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/");
    await page.getByRole("button", { name: "Try demo project" }).click();
    await expect(page.getByLabel("Project name")).toBeVisible();
    for (const selector of ["h1", ".tutor-intro p", "input:not([type=checkbox])", "button.primary:not(:disabled)"]) {
      await expect(page.locator(selector).first()).toBeVisible();
    }
    const contrast = await page.evaluate(() => {
      const luminance = (color: string) => {
        const channels = color
          .match(/[\d.]+/g)!
          .slice(0, 3)
          .map(Number)
          .map((c) => {
            const s = c / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          });
        return (
          channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722
        );
      };
      return [
        document.querySelector("h1")!,
        document.querySelector(".tutor-intro p")!,
        document.querySelector("input:not([type=checkbox])")!,
        document.querySelector("button.primary:not(:disabled)")!,
      ].map((element) => {
        const foreground = getComputedStyle(element).color;
        let parent: Element | null = element;
        let background = "";
        while (parent) {
          background = getComputedStyle(parent).backgroundColor;
          if (background !== "rgba(0, 0, 0, 0)" && background !== "transparent")
            break;
          parent = parent.parentElement;
        }
        const a = luminance(foreground),
          b = luminance(background);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      });
    });
    contrast.forEach((ratio) => expect(ratio).toBeGreaterThanOrEqual(4.5));
    await page.screenshot({
      path: `test-results/tutor-dark-${width}.png`,
      fullPage: true,
    });
    for (const route of ["projects", "progress", "settings"]) {
      await page.goto(`/#/${route}`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    expect(errors).toEqual([]);
  });
