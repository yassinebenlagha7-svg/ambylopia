import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
const password =
  process.env.DEMO_PASSWORD ||
  readFileSync("../.env", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("DEMO_PASSWORD="))
    ?.split("=")[1] ||
  "";
async function signIn(
  page: import("@playwright/test").Page,
  account = "demo-parent",
) {
  await page.goto("/");
  await page.getByLabel("Demo account").selectOption(account);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Enter your space" }).click();
  await expect(
    page.getByRole("button", { name: "Overview", exact: true }),
  ).toBeVisible();
}
test("parent consent, all games, save, subscription, export and mobile", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signIn(page);
  await page.screenshot({
    path: "test-results/dashboard-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Family profiles", exact: true })
    .click();
  const enable = page
    .getByRole("button", { name: "Enable demo consent", exact: true })
    .first();
  if (await enable.isVisible()) await enable.click();
  for (const name of ["Star Catcher", "Orbit Breaker", "Pattern Pairs"]) {
    await page
      .getByRole("button", { name: "Game library", exact: true })
      .click();
    await page
      .locator("article")
      .filter({ has: page.getByRole("heading", { name, exact: true }) })
      .getByRole("button", { name: "Explore this game" })
      .click();
    await expect(page.locator("canvas")).toBeVisible();
    await page.locator(".game-canvas").focus();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Resume", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await page.screenshot({
      path: `test-results/${name.replaceAll(" ", "-")}.png`,
      fullPage: true,
    });
    await page.getByRole("button", { name: "End round", exact: true }).click();
    await page
      .getByRole("button", { name: "Save results", exact: true })
      .click();
    await expect(
      page.getByText("Results saved to your dashboard."),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Back to dashboard", exact: true })
      .click();
  }
  await page.getByRole("button", { name: "Demo plans", exact: true }).click();
  await page
    .getByRole("button", { name: "Simulate this plan" })
    .first()
    .click();
  await expect(
    page.getByText("Simulated plan updated. No money was charged."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Simulate declined payment" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Simulated payment declined",
  );
  await page
    .getByRole("button", { name: "Privacy & about", exact: true })
    .click();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export my demo family data" })
    .click();
  expect((await downloadPromise).suggestedFilename()).toContain("synthetic");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Overview", exact: true }).click();
  await page.screenshot({
    path: "test-results/dashboard-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("role dashboards and signed-out protection", async ({ page }) => {
  await signIn(page, "demo-clinician");
  await page.getByRole("button", { name: "Assigned profiles" }).click();
  await expect(page.getByRole("heading", { name: "Nova Fox" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Enable demo consent" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "demo-admin");
  await expect(
    page.getByRole("heading", { name: "Recent audit events" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Game library", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Sign out" }).click();
  await signIn(page, "demo-child");
  await expect(
    page.getByRole("heading", { name: "Ready for a little adventure?" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Demo plans", exact: true }),
  ).toHaveCount(0);
});
