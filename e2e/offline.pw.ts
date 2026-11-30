import { test, expect } from "playwright/test";

test("reloads offline, runs real code and restores a backup", async ({
  page,
  context,
}) => {
  const failures: string[] = [];
  page.on("requestfailed", (request) =>
    failures.push(`${request.url()}: ${request.failure()?.errorText}`),
  );
  page.on("pageerror", (error) => failures.push(error.message));
  await page.goto("/#/projects");
  await expect(
    page.getByText("Saved here · offline ready", { exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise<void>((r) =>
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => r(),
          { once: true },
        ),
      );
  });
  await page.getByRole("button", { name: "Start The room scheduler" }).click();
  await page.getByRole("button", { name: "Use dark mode" }).click();
  await page
    .getByLabel("Your JavaScript")
    .fill(
      "function solve(i) { return i.bookings.some(b=>b.start < i.request.end && b.end > i.request.start); }",
    );
  await page.getByRole("button", { name: "Run checks", exact: true }).click();
  await expect(
    page.getByText("6 of 6 checks passed", { exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("heading", { name: "The room scheduler", exact: true }),
    failures.join("\n"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Run checks", exact: true }).click();
  await expect(
    page.getByText("6 of 6 checks passed", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: "Settings", exact: true })
    .click();
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download backup" }).click();
  const backup = await pending;
  const path = await backup.path();
  await page
    .getByRole("button", { name: "Restore backup", exact: true })
    .click();
  await page
    .getByLabel(
      "Choose a SkillProof JSON backup to replace authored exercise sessions",
    )
    .setInputFiles(path!);
  await expect(
    page.getByText("Backup restored. Cloud approvals were not imported.", {
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Practice projects", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Continue The room scheduler" })
    .click();
  await expect(page.getByLabel("Your JavaScript")).toHaveValue(/bookings.some/);
});

test("finishes a delayed retest using an explicitly simulated test clock", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/#/projects");
  await page.getByRole("button", { name: "Start The shopping cart" }).click();
  await page
    .getByLabel("Your explanation")
    .fill(
      "The original function sums unit prices without multiplying by the quantity of each item.",
    );
  await page.getByRole("radio", { name: "500", exact: true }).check();
  await page
    .getByLabel("Your JavaScript")
    .fill(
      "function solve(i) { return i.items.reduce((s,x) => s+Math.round(x.priceCents*x.qty*(x.eligible?1-i.discountPercent/100:1)),0); }",
    );
  await page.getByRole("button", { name: "Run checks", exact: true }).click();
  await page
    .getByRole("button", { name: "Start independent challenge" })
    .click();
  await page
    .getByLabel("Your JavaScript")
    .fill(
      "function solve(i) { return i.subtotalCents>=i.minimumCents?Math.max(0,i.subtotalCents-i.couponCents):i.subtotalCents; }",
    );
  await page.getByRole("button", { name: "Run checks", exact: true }).click();
  await page.getByRole("button", { name: "Schedule retention check" }).click();
  await expect(
    page.getByRole("button", { name: "Start retention check" }),
  ).toBeDisabled();
  const now = await page.evaluate(() => Date.now());
  await page.clock.setSystemTime(now + 86_400_001);
  await page.reload();
  await page.getByRole("button", { name: "Start retention check" }).click();
  await page
    .getByLabel("Your JavaScript")
    .fill(
      "function solve(i) { return i.subtotalCents===0?0:i.subtotalCents+(i.subtotalCents>=i.freeFromCents?0:i.shippingCents); }",
    );
  await page.getByRole("button", { name: "Run checks", exact: true }).click();
  await page.getByRole("button", { name: "Finish learning loop" }).click();
  await expect(
    page.getByRole("heading", { name: "You completed this learning loop" }),
  ).toBeVisible();
});
