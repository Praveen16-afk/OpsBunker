import assert from "node:assert/strict";
import { checkReports } from "./reports.playwright.mjs";
import { capture } from "./verification.mjs";

// The auth harness supplies an isolated test host with a disposable owner.
export async function checkWorkEntries({
  page,
  button,
  main,
  checkWidth,
  origin,
  projectId,
}) {
  console.log("linked work entry and filtered empty state");
  const field = (name) => main.getByLabel(name, { exact: true });
  const heading = (name) => main.getByRole("heading", { name, exact: true });
  const row = (name) => main.getByRole("link", { name: new RegExp(name) });
  const list = main.getByRole("link", { name: "Work entries", exact: true });
  assert.equal(await field("Filter by project").inputValue(), projectId);
  await field("From").fill("2026-04-09");
  await heading("No matching entries").waitFor();
  await field("To").fill("2026-04-08");
  await main.getByRole("alert").waitFor();
  await field("From").fill("2026-04-08");
  await row("Review build").click();
  await main.getByText("Checked release notes").waitFor();
  await main.getByText("Private", { exact: true }).waitFor();
  await list.click();
  await row("Review build").waitFor();
  assert.equal(await field("From").inputValue(), "2026-04-08");
  await button("Clear filters").click();
  console.log("new entry, optional sections, existing and new tags");
  await button("New entry").click();
  await heading("New entry").waitFor();
  await checkWidth();
  await field("Task title").fill("Improve checks");
  await field("Work date").fill("2026-04-08");
  await field("Description").fill("Expanded date coverage.");
  await field("Task category").selectOption("Testing");
  await field("Sensitivity").selectOption("ShareableSanitized");
  await field("Technology tags").fill("post");
  await button("PostgreSQL").click();
  await field("Technology tags").fill("C#");
  await button("Add tag").click();
  for (const name of [
    "Outcome",
    "Impact",
    "Blockers",
    "Learnings",
    "Next steps",
  ]) {
    await main.locator("summary").filter({ hasText: name }).click();
    await field(name).fill("Example " + name);
  }
  await button("Add evidence reference").click();
  await field("Reference label").fill("Release checklist");
  await field("URL (optional)").fill("https://example.invalid/review");
  await main.getByRole("checkbox", { name: /permission/ }).check();
  await capture(page, "new-entry");
  console.log("save failure keeps draft and retry persists all fields");
  await page.route("**/api/entries", (route) => route.abort(), { times: 1 });
  await button("Save entry").click();
  await main.getByRole("alert").waitFor();
  assert.equal(await field("Task title").inputValue(), "Improve checks");
  await button("Save entry").click();
  await heading("Improve checks").waitFor();
  await page.reload();
  await main.getByText("Example Next steps").waitFor();
  await main.getByText("Shareable Sanitized").waitFor();
  await main.getByText("PostgreSQL", { exact: true }).waitFor();
  await main.getByText("C#", { exact: true }).waitFor();
  await main.getByText("Release checklist", { exact: true }).waitFor();
  await button("Add reference").click();
  const modal = page.getByRole("dialog");
  await modal.getByLabel("Reference label").fill("Test run");
  await modal.getByLabel("External ID (optional)").fill("QA-14");
  await modal.getByRole("checkbox").check();
  await button("Save reference").click();
  await main.getByText("Test run", { exact: true }).waitFor();
  await capture(page, "evidence");
  const detail = page.url();
  await page.getByRole("link", { name: "Dashboard", exact: true }).click();
  await main.locator(".metric").getByText("50%").waitFor();
  await main.locator(".metric").getByText("1h 35m").waitFor();
  await capture(page, "dashboard");
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Open navigation").click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Work entries", exact: true })
    .click();
  await row("Improve checks").waitFor();
  await page.getByRole("dialog").waitFor({state:"hidden"});
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.locator("aside").getByRole("link", { name: "Dashboard", exact: true }).click();
  await main.locator(".metric").getByText("50%").waitFor();
  await page.keyboard.press("Control+k");
  await page.getByRole("option", { name: "New project", exact: true }).click();
  await page.getByLabel("Project name").waitFor();
  await button("Cancel").click();
  await page.goto(detail);
  await main.getByText("Test run", { exact: true }).waitFor();
  await checkReports({ page, main, button, checkWidth });
  await heading("Improve checks").waitFor();
  console.log("advanced filters, URL state and keyboard search");
  await list.click();
  await field("Search work entries").fill("expanded");
  await field("Filter by project").selectOption(projectId);
  await field("Filter by technology").selectOption("C#");
  await field("Filter by category").selectOption("Testing");
  await field("Filter by sensitivity").selectOption("ShareableSanitized");
  await field("Filter by evidence").selectOption("true");
  await field("Sort entries").selectOption("longest");
  await row("Improve checks").waitFor();
  assert.equal(await row("Review build").count(), 0);
  await page.reload();
  await row("Improve checks").waitFor();
  assert.equal(await field("Filter by technology").inputValue(), "C#");
  assert.equal(await field("Sort entries").inputValue(), "longest");
  assert.equal(await field("Search work entries").inputValue(), "expanded");
  await capture(page, "entries");
  await checkWidth();
  await page.setViewportSize({ width: 390, height: 844 });
  await button("Filters").click();
  await checkWidth();
  await button("Remove technology filter").click();
  assert.equal(new URL(page.url()).searchParams.has("tag"), false);
  await field("Filter by evidence").selectOption("false");
  await heading("No matching entries").waitFor();
  await button("Clear filters").click();
  await row("Review build").waitFor();
  assert.equal(new URL(page.url()).search, "");
  await page.keyboard.press("Control+k");
  const command = page.getByPlaceholder("Search entries, projects or actions…");
  const matches = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === "/api/entries" &&
      url.searchParams.get("q") === "coverage" &&
      response.ok()
    );
  });
  await command.fill("coverage");
  await matches;
  const result = page.getByRole("option", { name: /Improve checks/ });
  await result.waitFor();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await heading("Improve checks").waitFor();
  console.log("mobile editing and deletion cancellation");
  await page.setViewportSize({ width: 390, height: 844 });
  await checkWidth();
  await button("Edit entry").click();
  await field("Task title").fill("Updated checks");
  await field("Hours").fill("2");
  await field("Minutes").fill("15");
  await button("Remove C#").click();
  await checkWidth();
  await button("Save changes").click();
  await heading("Updated checks").waitFor();
  await main.getByText("2h 15m").waitFor();
  await button("Remove reference Test run").click();
  await button("Remove reference").click();
  await button("Remove reference Test run").waitFor({ state: "hidden" });
  await main.getByText("Release checklist", { exact: true }).waitFor();
  assert.equal(await main.getByText("C#", { exact: true }).count(), 0);
  await button("Delete").click();
  await button("Cancel").click();
  await heading("Updated checks").waitFor();
  await button("Delete").click();
  await button("Confirm deletion").click();
  await row("Review build").waitFor();
  await checkWidth();

  console.log("real pagination and list retry");
  // Populate a second page through the same test API, without writing to development.
  const csrf = await (await page.request.get(origin + "api/auth/csrf")).json();
  const headers = { "X-CSRF-TOKEN": csrf.requestToken };
  const ids = [];
  for (let i = 0; i < 10; i++) {
    const response = await page.request.post(origin + "api/entries", {
      headers,
      data: {
        projectId,
        title: "Pagination " + i,
        description: "Sample task",
        workDate: "2026-04-09",
        minutesSpent: 10,
      },
    });
    assert.equal(response.status(), 201);
    ids.push((await response.json()).id);
  }
  await page.route("**/api/entries?*", (route) => route.abort(), { times: 1 });
  await page.reload();
  await button("Try again").click();
  await main.getByText("Page 1 of 2").waitFor();
  await checkWidth();
  await field("Sort entries").selectOption("shortest");
  await main.getByText("Page 1 of 2").waitFor();
  await button("Next").click();
  assert.equal(new URL(page.url()).searchParams.get("sort"), "shortest");
  await main.getByText("Page 2 of 2").waitFor();
  await row("Review build").waitFor();
  await field("Search work entries").fill("pagination");
  await row("Pagination 0").waitFor();
  assert.equal(new URL(page.url()).searchParams.has("page"), false);
  assert.equal(await row("Review build").count(), 0);
  await button("Remove search filter").click();
  await main.getByText("Page 1 of 2").waitFor();
  await button("Next").click();
  await button("Previous").click();
  await main.getByText("Page 1 of 2").waitFor();
  for (const id of ids) {
    assert.equal(
      (
        await page.request.delete(origin + "api/entries/" + id, { headers })
      ).status(),
      204,
    );
  }
  console.log("remove quick entry and verify empty list");
  await page.reload();
  await row("Review build").click();
  await button("Delete").click();
  await button("Confirm deletion").click();
  await heading("No work entries yet").waitFor();
  await page.setViewportSize({ width: 1280, height: 800 });
}
