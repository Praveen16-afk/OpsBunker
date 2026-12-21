import assert from "node:assert/strict";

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
  await button("Next").click();
  await main.getByText("Page 2 of 2").waitFor();
  await row("Review build").waitFor();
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
