import { test, expect } from "playwright/test";

test("Prism motion is visibly different after one second and beams pause too", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const distance = await page.locator(".prism-object").evaluate((e) => {
    const animation = e.getAnimations()[0]!;
    animation.pause();
    animation.currentTime = 0;
    const start = e.getBoundingClientRect();
    animation.currentTime = 1000;
    const end = e.getBoundingClientRect();
    return Math.max(
      Math.abs(end.x - start.x),
      Math.abs(end.y - start.y),
      Math.abs(end.width - start.width),
    );
  });
  expect(distance).toBeGreaterThan(2);
  expect(
    await page
      .locator(".prism-rays path")
      .evaluate((e) => getComputedStyle(e).animationName),
  ).toBe("prism-light");
  await page
    .getByRole("button", { name: "Pause background motion", exact: true })
    .click();
  expect(
    await page
      .locator(".prism-rays path")
      .evaluate((e) => getComputedStyle(e).animationPlayState),
  ).toBe("paused");
});

test("chosen Prism design uses the warm dark palette and supports quiet motion", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: "Find a path through unfamiliar code.",
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.locator(".prism-illustration")).toBeVisible();
  expect(
    await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--canvas")
        .trim(),
    ),
  ).toBe("#342b35");
  await expect(
    page.getByRole("button", { name: "Play background motion", exact: true }),
  ).toBeVisible();
  expect(
    await page
      .locator(".prism-object")
      .evaluate((e) => getComputedStyle(e).animationName),
  ).toBe("none");
  await page
    .getByRole("button", { name: "Play background motion", exact: true })
    .click();
  expect(
    await page
      .locator(".prism-object")
      .evaluate((e) => getComputedStyle(e).animationName),
  ).toBe("prism-turn");
  await expect(
    page.getByRole("button", { name: "Pause background motion", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Pause background motion", exact: true })
    .click();
  expect(
    await page
      .locator(".prism-object")
      .evaluate((e) => getComputedStyle(e).animationPlayState),
  ).toBe("paused");
  await page.setViewportSize({ width: 390, height: 900 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page
    .getByRole("button", { name: "Try demo project", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create learning session", exact: true })
    .click();
  await expect(page.getByText(/Learning session saved/)).toBeVisible();
});
