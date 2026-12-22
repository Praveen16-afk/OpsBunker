// Launched by SettingsTests with a disposable owner and loopback Kestrel instance.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { createServer } from "vite";

const target = new URL(process.argv[2]);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(target.hostname));
assert.ok(Number(target.port) > 0 && target.port !== "5280");
const password = readFileSync(0, "utf8").trim();
assert.ok(password.length > 15);
const vite = await createServer({
  logLevel: "silent",
  cacheDir: "node_modules/.vite-settings-test",
  server: {
    host: "127.0.0.1",
    port: 5197,
    strictPort: true,
    proxy: { "/api": target.origin },
  },
});
let browser;
try {
  await vite.listen();
  const origin = vite.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    timezoneId: "America/Los_Angeles",
    colorScheme: "dark",
    viewport: { width: 1366, height: 950 },
  });
  page.setDefaultTimeout(30000);
  page.on("response", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith("/api/")) console.log(path, r.status());
  });
  let errors = 0;
  page.on("pageerror", () => errors++);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const signIn = async (secret) => {
    await page.getByLabel("Email address").fill("test@example.invalid");
    await page.locator("#password").fill(secret);
    await button("Sign in").click();
    await page.waitForURL("**/dashboard");
  };
  console.log("Login and profile");
  await page.goto(origin + "login");
  await signIn(password);
  await page.locator("a[href='/settings']").first().click();
  const display = page.getByLabel("Display name");
  await display.waitFor();
  assert.equal(await display.inputValue(), "Test Owner");
  assert.equal(await button("System").getAttribute("aria-pressed"), "true");
  await page.emulateMedia({ colorScheme: "light" });
  await page.locator("html:not(.dark)").waitFor();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator("html.dark").waitFor();
  await button("Sunday").click();
  await button("Monday").click();
  assert.ok(await button("Save changes").isDisabled());
  await button("Tuesday").click();
  await display.fill("Avery Lane");
  await page.locator("#zone").selectOption("Pacific/Kiritimati");
  if (process.env.OPSBUNKER_SETTINGS_PREVIEW)
    await page.screenshot({
      path: process.env.OPSBUNKER_SETTINGS_PREVIEW,
      fullPage: true,
    });
  await button("Light").click();
  await button("Save changes").click();
  await page.getByText("Settings saved").waitFor();
  console.log("Saved theme, schedule and display name");
  await page.reload();
  await display.waitFor();
  assert.equal(await display.inputValue(), "Avery Lane");
  assert.equal(await page.locator("#zone").inputValue(), "Pacific/Kiritimati");
  assert.equal(await button("Tuesday").getAttribute("aria-pressed"), "true");
  await page.locator("html:not(.dark)").waitFor();
  await button("Switch theme").click();
  await page.locator("html.dark").waitFor();
  assert.equal(await button("Dark").getAttribute("aria-pressed"), "true");
  console.log("Export dialogs");
  for (const [label, index] of [
    ["JSON", 0],
    ["Markdown", 1],
  ]) {
    await button("Export " + label).click();
    await page.getByRole("dialog").waitFor();
    assert.ok(await page.getByRole("radio").nth(index).isChecked());
    if (label === "JSON") {
      await page.getByRole("dialog").getByRole("checkbox").check();
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        button("Download").click(),
      ]);
      const backup = JSON.parse(readFileSync(await download.path(), "utf8"));
      assert.deepEqual(backup.preferences.workingDays, [2]);
      assert.equal(backup.preferences.theme, "dark");
      await download.delete();
    } else await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
  }
  console.log("Entry date and dashboard");
  await page.goto(origin + "entries/new");
  const date = page.locator('input[name="workDate"]');
  await date.waitFor();
  assert.equal(
    await date.inputValue(),
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Pacific/Kiritimati" }).format(
      new Date(),
    ),
  );
  await date.fill("2026-02-02");
  await page.getByText(/Outside your working days/).waitFor();
  await page.goto(origin + "dashboard");
  await page.getByText(/Welcome back, Avery/).waitFor();
  await page.getByText(/[01]\/1 workdays/).waitFor();
  await page.goto(origin + "reports");
  await button("Custom").click();
  await page.getByLabel("From", { exact: true }).fill("2026-02-02");
  await page.getByLabel("To", { exact: true }).fill("2026-02-08");
  await page.getByText("1 of 1 scheduled days logged").waitFor();
  console.log("Mobile and password");
  await page.goto(origin + "settings");
  await display.waitFor();
  for (const width of [768, 375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    );
  }
  await button("Change password").click();
  const next = randomUUID();
  await page.locator("#current").fill(password);
  await page.locator("#next").fill(next);
  await page.locator("#confirm").fill(randomUUID());
  await button("Update password").click();
  await page.getByText("New passwords do not match.").waitFor();
  await page.locator("#confirm").fill(next);
  await button("Update password").click();
  await page.getByText("Password changed").waitFor();
  await button("Sign out").click();
  await page.waitForURL("**/login");
  await signIn(next);
  assert.equal(errors, 0);
} catch (error) {
  console.log(
    "Failed at",
    error.name,
    error.stack.match(/settings\.playwright\.mjs:\d+:\d+/)?.[0],
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  await vite.close();
}
