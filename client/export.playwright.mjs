import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { capture as capturePage } from "./verification.mjs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function checkExports({ page, button, checkWidth }) {
  console.log("authenticated report and backup downloads");
  const nav = (name) =>
    page.getByRole("navigation").getByRole("link", { name, exact: true });
  const dialog = page.getByRole("dialog", { name: "Export data" });
  const field = (name) => dialog.getByLabel(name, { exact: true });
  const download = dialog.getByRole("button", {
    name: "Download",
    exact: true,
  });
  const capture = async (name) => {
    await checkWidth();
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
    if (process.env.OPSBUNKER_EXPORT_PREVIEW === "1")
      await page.screenshot({
        path: join(tmpdir(), "opsbunker-qa-" + name + ".png"),
      });
  };
  const save = async (pattern) => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      download.click(),
    ]);
    assert.match(file.suggestedFilename(), pattern);
    const text = await readFile(await file.path(), "utf8");
    await file.delete();
    await dialog.waitFor({ state: "hidden" });
    return text;
  };
  await button("Export").click();
  await dialog.waitFor();
  assert.ok(await field("Markdown").isChecked());
  assert.equal(await field("From").inputValue(), "2026-04-06");
  assert.equal(await field("To").inputValue(), "2026-04-12");
  assert.ok(await download.isDisabled());
  await capture("exportmd");
  await field("To").fill("2026-04-01");
  await dialog.getByRole("alert").waitFor();
  await field("To").fill("2026-04-08");
  const review = dialog.getByRole("checkbox", { name: /review this report/i });
  await review.check();
  await field("Project").selectOption({ label: "First project" });
  assert.ok(await download.isDisabled());
  await review.check();
  await page.route("**/api/export?*", (r) => r.abort(), { times: 1 });
  await download.click();
  await dialog.getByRole("alert").waitFor();
  const md = await save(/^opsbunker-report-.*\.md$/);
  assert.ok(
    md.includes("Improve checks") &&
      md.includes("Example Learnings") &&
      md.includes("Example Outcome"),
  );
  assert.ok(md.includes("2026-04-06 to 2026-04-08"));
  assert.ok(!md.includes("Release checklist"));
  assert.ok(
    !md.includes("Review build") && !md.includes("First project description"),
  );
  await nav("Settings").click();
  await page.getByLabel("Display name").waitFor();
  await capturePage(page, "settings");
  await button("Export JSON").click();
  await dialog.getByText("Full private backup").waitFor();
  assert.equal(await field("From").inputValue(), "");
  await field("Project").selectOption({ label: "First project" });
  await dialog.getByText("Filtered private export").waitFor();
  await field("Project").selectOption("");
  await field("Markdown").check();
  await dialog.getByRole("checkbox", { name: /permission/ }).check();
  await field("JSON").check();
  assert.equal(await dialog.getByRole("checkbox").count(), 1);
  await page.setViewportSize({ width: 375, height: 812 });
  await capture("exportjson");
  await page.setViewportSize({ width: 320, height: 700 });
  await capture("exporttiny");
  await dialog.getByRole("checkbox").check();
  const text = await save(/^opsbunker-private-backup-.*\.json$/);
  const backup = JSON.parse(text);
  assert.equal(backup.evidenceReferences.length, 2);
  await writeFile(process.env.OPSBUNKER_MVP_BACKUP, text, { flag: "wx" });
  assert.equal(backup.schemaVersion, 1);
  assert.equal(backup.preferences.theme, "dark");
  assert.equal(backup.preferences.timeZone, "Asia/Kolkata");
  assert.ok(
    backup.workEntries.some(
      (e) => e.title === "Review build" && e.sensitivity === "Private",
    ),
  );
  assert.equal(backup.workEntries.length, 2);
  assert.equal(backup.workEntryTags.length, 3);
  assert.equal(backup.scope.isFullBackup, true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByLabel("Display name").fill("Demo Owner");
  await button("Saturday").click();
  await button("Save changes").click();
  await page.getByText("Settings saved").waitFor();
  await nav("Reports").click();
  await page.getByRole("main").getByText("Example Outcome").waitFor();
}
