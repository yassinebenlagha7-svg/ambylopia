import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";

const password =
  process.env.DEMO_PASSWORD ??
  readFileSync("../.env", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith("DEMO_PASSWORD="))
    ?.split("=")[1] ??
  "";
const SHOTS = "../docs/screenshots";
const submit = (page: Page, name: string) =>
  page.locator("form").getByRole("button", { name });

async function signIn(page: Page, account = "demo-parent") {
  await page.goto("/");
  await page.getByLabel("Username").fill(account);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await submit(page, "Sign in").click();
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeVisible();
}

async function signOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(submit(page, "Sign in")).toBeVisible();
}

async function nav(page: Page, name: string) {
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name, exact: true })
    .click();
}

async function expectAccessible(page: Page, context: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(
    serious.map(
      (v) =>
        `${context}: ${v.id} ${v.nodes
          .map((n) => n.target.join(" "))
          .slice(0, 3)
          .join(" | ")}`,
    ),
  ).toEqual([]);
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    // Expected by design: 401 from the signed-out session probe, 402 from the
    // simulated payment decline. Anything else fails the test.
    const expected = /status of 40[12] \((Unauthorized|Payment Required)\)/;
    if (m.type() === "error" && !expected.test(m.text())) errors.push(m.text());
  });
  return errors;
}

test("login page is accessible and rejects a wrong password", async ({
  page,
}) => {
  await page.goto("/");
  await page.screenshot({ path: `${SHOTS}/login.png` });
  await expectAccessible(page, "login");
  await page.getByLabel("Or try a demo account").selectOption("demo-parent");
  await expect(page.getByLabel("Username")).toHaveValue("demo-parent");
  await page.getByLabel("Password", { exact: true }).fill("not-the-password");
  await submit(page, "Sign in").click();
  await expect(page.getByRole("alert")).toContainText("Incorrect");
});

test("parent dashboard shows analytics from synthetic history", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await signIn(page);
  await expect(page.getByRole("heading", { name: /Nova Fox/ })).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Accuracy: \d+ values/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Fellow-eye contrast/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Accuracy by screen area" }),
  ).toBeVisible();
  await expect(page.getByText("Earned").first()).toBeVisible();
  await page.screenshot({
    path: `${SHOTS}/dashboard-light.png`,
    fullPage: true,
  });
  await expectAccessible(page, "dashboard");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.screenshot({
    path: `${SHOTS}/dashboard-dark.png`,
    fullPage: true,
  });
  await expectAccessible(page, "dashboard dark");
  await page.getByRole("button", { name: "System theme" }).click();
  // Chart hover tooltip.
  const chart = page.getByRole("img", { name: /Accuracy: \d+ values/ });
  const box = (await chart.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await expect(page.locator(".tooltip").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("all five games start, pause, end and save", async ({ page }) => {
  test.setTimeout(360_000);
  const errors = collectErrors(page);
  await signIn(page);
  for (const name of [
    "Star Catcher",
    "Orbit Breaker",
    "Pattern Pairs",
    "Glow Finder",
    "Comet Tracker",
  ]) {
    await nav(page, "Games");
    if (name === "Star Catcher") {
      await page.screenshot({ path: `${SHOTS}/games.png`, fullPage: true });
      await expectAccessible(page, "games");
    }
    await page.getByRole("button", { name: `Play ${name}` }).click();
    await expect(page.locator("canvas")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Glasses on?" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Start round" }).click();
    await page.locator(".game-canvas").focus();
    for (const key of [
      "ArrowRight",
      "ArrowDown",
      "Space",
      "ArrowLeft",
      "Enter",
    ])
      await page.keyboard.press(key);
    await page.mouse.move(700, 500);
    await page.waitForTimeout(1500);
    if (name === "Glow Finder" || name === "Star Catcher")
      await page.screenshot({
        path: `${SHOTS}/game-${name.toLowerCase().replace(" ", "-")}.png`,
      });
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Resume", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await page.getByRole("button", { name: "End round" }).click();
    await page.getByRole("button", { name: "Save results" }).click();
    await page.getByRole("button", { name: "Back to games" }).click();
  }
  await expect(page.getByRole("heading", { name: /Nova Fox/ })).toBeVisible();
  await expect(
    page
      .locator(".card")
      .filter({ has: page.getByRole("heading", { name: "Play journal" }) })
      .locator("tbody tr")
      .filter({ hasText: "Comet Tracker" })
      .first(),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("training settings: calibrate, change contrast mode and camera permission", async ({
  page,
}) => {
  await signIn(page);
  await nav(page, "Training settings");
  await expect(
    page.getByRole("heading", { name: "1 · Glasses check" }),
  ).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/settings.png`, fullPage: true });
  await expectAccessible(page, "settings");
  const save = page.getByRole("button", { name: "Save changes" });
  await expect(save).toBeDisabled();
  await page.getByRole("button", { name: "Manual" }).click();
  await page.getByRole("switch", { name: /Allow camera features/ }).check();
  await save.click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Manual" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByRole("switch", { name: /Allow camera features/ }),
  ).toBeChecked();
  // Camera controls appear in the player once allowed; they are not activated here.
  await nav(page, "Games");
  await page.getByRole("button", { name: "Play Star Catcher" }).click();
  await expect(
    page.getByRole("button", { name: "Session monitor" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start round" }).click();
  await page.getByRole("button", { name: "End round" }).click();
  await page.getByRole("button", { name: "Leave without saving" }).click();
  await nav(page, "Training settings");
  await page.getByRole("button", { name: "Adaptive" }).click();
  await page.getByRole("switch", { name: /Allow camera features/ }).uncheck();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
});

test("profiles: add, consent, erase; report, plans and export", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await signIn(page);
  await nav(page, "Profiles");
  await page.getByRole("button", { name: "Add profile" }).click();
  await page.getByLabel("Synthetic nickname").selectOption("Milo Bear");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add profile" })
    .click();
  await expect(page.getByText("Milo Bear added.")).toBeVisible();
  const card = page
    .locator(".card")
    .filter({ has: page.getByRole("heading", { name: "Milo Bear" }) });
  await card.getByRole("switch").check();
  await expect(card.getByText("Play allowed")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/profiles.png`, fullPage: true });
  await card.getByRole("button", { name: "Erase Milo Bear" }).click();
  await page.getByRole("button", { name: "Erase permanently" }).click();
  await expect(page.getByRole("heading", { name: "Milo Bear" })).toHaveCount(0);

  await nav(page, "Progress report");
  await expect(
    page.getByRole("heading", { name: "Contrast changes and reasons" }),
  ).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/report.png`, fullPage: true });
  await expectAccessible(page, "report");

  await nav(page, "Plans & billing");
  await page.getByRole("button", { name: "Choose Premium" }).click();
  const checkout = page.getByRole("dialog", { name: "Sandbox checkout" });
  await expect(checkout).toContainText("No card details are collected");
  await checkout
    .getByRole("button", { name: "Simulate declined payment" })
    .click();
  await expect(page.getByText("Simulated payment declined")).toBeVisible();
  await page.getByRole("button", { name: "Choose Premium" }).click();
  await checkout
    .getByRole("button", { name: "Simulate successful payment" })
    .click();
  await expect(page.getByText("Premium plan active (sandbox).")).toBeVisible();

  await nav(page, "Privacy & about");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Export family data/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^amblyplay-export-/);
  expect(errors).toEqual([]);
});

test("mobile layout has no horizontal overflow and a working menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.screenshot({
    path: `${SHOTS}/dashboard-mobile.png`,
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Open menu" }).click();
  await nav(page, "Games");
  await expect(page.getByRole("heading", { name: /Five games/ })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("role separation in the interface", async ({ page }) => {
  await signIn(page, "demo-clinician");
  await expect(
    page.getByRole("link", { name: "Games", exact: true }),
  ).toHaveCount(0);
  await nav(page, "Training settings");
  await expect(
    page.getByRole("switch", { name: /Allow camera features/ }),
  ).toBeDisabled();
  await page.screenshot({
    path: `${SHOTS}/clinician-settings.png`,
    fullPage: true,
  });
  await signOut(page);

  await signIn(page, "demo-admin");
  await expect(
    page.getByRole("heading", { name: "Recent audit events" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Profiles", exact: true }),
  ).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/admin.png`, fullPage: true });
  await signOut(page);

  await signIn(page, "demo-child");
  await expect(
    page.getByRole("heading", { name: /Ready to play/ }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Plans" })).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/child-home.png`, fullPage: true });
  await expectAccessible(page, "child");
  await signOut(page);

  await signIn(page, "demo-other-parent");
  await expect(page.getByRole("heading", { name: /Luna Owl/ })).toBeVisible();
  await expect(page.getByText("Nova Fox")).toHaveCount(0);
});

test("a new parent registers, accepts the notice and deletes the account", async ({
  page,
}) => {
  const errors = collectErrors(page);
  const username = `e2e-family-${Date.now().toString(36)}`;
  const secret = "e2e-registration-password";
  await page.goto("/");
  await page.getByRole("button", { name: "Create account" }).first().click();
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page.getByLabel("Repeat password").fill(secret);
  await page.getByRole("button", { name: "privacy notice" }).first().click();
  await expect(
    page.getByRole("dialog").getByText(/KVKK Art\. 11/),
  ).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  await page.getByRole("checkbox").check();
  await expectAccessible(page, "registration");
  await page.screenshot({ path: `${SHOTS}/register.png` });
  await page
    .locator("form")
    .getByRole("button", { name: "Create account" })
    .click();
  await expect(
    page.getByRole("navigation", { name: "Main navigation" }),
  ).toBeVisible();
  // A brand-new family starts empty: no demo children are visible.
  await nav(page, "Profiles");
  await expect(page.getByText("Nova Fox")).toHaveCount(0);

  await nav(page, "Privacy & about");
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Delete/ })
    .click();
  await expect(submit(page, "Sign in")).toBeVisible();

  // The account is gone: signing in again fails.
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(secret);
  await submit(page, "Sign in").click();
  await expect(page.getByRole("alert")).toContainText("Incorrect");
  expect(errors).toEqual([]);
});
