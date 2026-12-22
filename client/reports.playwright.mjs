import assert from "node:assert/strict";
import { checkExports } from "./export.playwright.mjs";
import { capture } from "./verification.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function checkReports({ page, main, button, checkWidth }) {
  console.log("report periods, breakdown and private copy");
  await page.route("**/api/reports/weekly?*", (route) => route.abort(), {
    times: 1,
  });
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Reports", exact: true })
    .click();
  await button("Try again").click();
  await main.getByText("Example Outcome").waitFor();
  await main.getByText("Example Impact").waitFor();
  await main.getByText("Example Learnings").waitFor();
  await main.getByText("Example Blockers").waitFor();
  await main.getByText("Example Next steps").waitFor();
  await main.getByText("PostgreSQL", { exact: true }).waitFor();
  await main.locator("summary").first().click();
  await main.getByRole("link", { name: "Review build" }).waitFor();
  await main.locator("summary").first().click();
  await checkWidth();
  if (process.env.OPSBUNKER_REPORT_PREVIEW === "1")
    await page.screenshot({
      path: join(tmpdir(), "opsbunker-qa-report.png"),
      fullPage: true,
    });

  await capture(page, "weekly");
  await checkExports({ page, button, checkWidth });
  // Capture the output without modifying the developer's OS clipboard.
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.reportCopy = text;
        },
      },
    }),
  );
  await button("Copy report").click();
  await page.getByText("Report copied").waitFor();
  const copy = await page.evaluate(() => window.reportCopy);
  for (const expected of [
    "2026-04-06 to 2026-04-12",
    "Review build",
    "Improve checks",
    "Example Outcome",
    "Example Impact",
    "Example Learnings",
    "Example Next steps",
    "Example Blockers",
    "Evidence references 2",
    "PostgreSQL",
    "Work entries 2",
  ]) {
    assert.ok(copy.includes(expected));
  }
  assert.ok(!copy.includes("Expanded date coverage"));
  await page.evaluate(() => {
    delete window.reportCopy;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    });
  });
  await button("Copy report").click();
  assert.equal(await page.getByLabel("Report text").inputValue(), copy);
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    delete navigator.clipboard;
  });

  await button("Previous period").click();
  await main.getByText("No work logged for this period").waitFor();
  assert.ok(await button("Copy report").isDisabled());
  await button("Next period").click();
  await main.getByText("Example Outcome").waitFor();
  await button("Monthly").click();
  await main.getByText("April 2026", { exact: true }).waitFor();
  await main.getByText("Example Outcome").waitFor();
  await main.locator(".metric").getByText("1h 35m", { exact: true }).waitFor();
  await capture(page, "monthly");
  await button("Next period").click();
  await main.getByText("May 2026", { exact: true }).waitFor();
  await main.getByText("No work logged for this period").waitFor();
  await button("Previous period").click();
  await main.getByText("Example Outcome").waitFor();
  await button("Custom").click();
  const field = (name) => main.getByLabel(name, { exact: true });
  await field("From").fill("2026-04-08");
  await field("To").fill("2026-04-07");
  await main.getByRole("alert").waitFor();
  assert.ok(await button("Copy report").isDisabled());
  await field("To").fill("2026-04-08");
  await main.getByText("Example Impact").waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  await checkWidth();
  if (process.env.OPSBUNKER_REPORT_PREVIEW === "1")
    await page.screenshot({
      path: join(tmpdir(), "opsbunker-qa-reportphone.png"),
      fullPage: true,
    });
  await page.setViewportSize({ width: 320, height: 760 });
  await checkWidth();
  await page.setViewportSize({ width: 1280, height: 800 });
  await main
    .getByRole("article")
    .getByRole("link", { name: "Improve checks" })
    .click();
}
