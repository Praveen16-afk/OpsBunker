// Invoked by the opt-in xUnit test with a disposable Identity owner.
import assert from "node:assert/strict";
import { checkWorkEntries } from "./entry.playwright.mjs";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { createServer } from "vite";
import { readFileSync } from "node:fs";
import { capture } from "./verification.mjs";

const target = new URL(process.argv[2]);
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(target.hostname));
assert.ok(Number(target.port) > 0 && !["5280", "5174"].includes(target.port));
assert.ok(process.env.OPSBUNKER_MVP_BACKUP);
const password = readFileSync(0, "utf8").trim();
assert.ok(password.length > 15);

const vite = await createServer({
  logLevel: "silent",
  cacheDir: "node_modules/.vite-auth-test",
  server: { port: 5197, strictPort: true, proxy: { "/api": target.origin } },
});
let browser;
try {
  await vite.listen();
  const origin = vite.resolvedUrls.local[0];
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ timezoneId: "America/Los_Angeles" });
  page.setDefaultTimeout(24000);
  const faults = [];
  let checkingExpired = false;
  const responses = {};
  let cancelled = 0,
    injected = 0,
    resourceErrors = 0;
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      if (msg.text().startsWith("Failed to load resource")) resourceErrors++;
      else faults.push("console error");
    }
  });
  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText;
    if (reason === "net::ERR_ABORTED") cancelled++;
    else if (reason === "net::ERR_FAILED") injected++;
    else faults.push("network " + reason);
  });
  page.on("request", (req) => {
    if (new URL(req.url()).hostname === "example.invalid")
      faults.push("external request");
  });
  let pageErrors = 0;
  page.on("pageerror", () => pageErrors++);
  const calls = [];
  let dashboardEntryPages = 0;
  page.on("response", (r) => {
    const path = new URL(r.url()).pathname;
    if (r.status() >= 400) {
      const code = r.status();
      responses[code] = (responses[code] ?? 0) + 1;
      if (
        !(
          code === 401 &&
          (checkingExpired ||
            ["/api/auth/me", "/api/auth/login"].includes(path))
        ) &&
        !(code === 409 && path === "/api/projects") &&
        !(code === 404 && path.startsWith("/api/projects/"))
      )
        faults.push("unexpected HTTP " + code);
    }
    if (
      path === "/api/entries" &&
      r.request().method() === "GET" &&
      new URL(page.url()).pathname === "/dashboard"
    )
      dashboardEntryPages++;
    if (path.startsWith("/api/auth/")) calls.push([path, r.status()]);
  });

  console.log("anonymous route guard");
  await page.goto(origin + "dashboard");
  await page.waitForURL("**/login");
  const email = page.getByLabel("Email address");
  const pass = page.locator("#password");
  const signIn = page.getByRole("button", { name: "Sign in", exact: true });
  await email.waitFor();
  await capture(page, "login");
  await email.focus();
  await page.keyboard.press("Tab");
  assert.ok(await pass.evaluate((el) => el === document.activeElement));
  assert.equal(await page.getByText("Weekly activity").count(), 0);
  await signIn.click();
  await page.getByText("Enter a valid email address.").waitFor();
  await email.fill("demo@example.invalid");
  await signIn.click();
  await page.getByText("Enter your password.").waitFor();

  console.log("invalid login");
  await pass.fill(randomUUID());
  await signIn.click();
  await page.getByText("Invalid email or password.").waitFor();
  await page.getByLabel("Switch theme").click();

  console.log("valid login");
  await pass.fill(password);
  await signIn.click();
  await page.waitForURL("**/dashboard");
  await page.getByText("Weekly activity").waitFor();
  assert.equal(
    await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    ),
    true,
  );
  assert.ok(
    (await page.context().cookies()).some(
      (c) => c.name === "OpsBunker.Session" && c.httpOnly,
    ),
  );
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [
    "theme",
  ]);
  await page.reload();
  await page.getByText("Weekly activity").waitFor();

  console.log("empty workspace and first project");
  await page.getByText("No work entries yet.").waitFor();
  await page.getByText("No project time logged yet.").waitFor();
  await page.getByText("No technologies logged yet.").waitFor();
  await page.locator(".metric").getByText("0%").waitFor();
  assert.equal(
    await page.getByText(/NaN|Atlas API|Orbit Web|Core Tools/).count(),
    0,
  );
  const main = page.getByRole("main");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const projects = page
    .getByRole("navigation")
    .getByRole("link", { name: "Projects", exact: true });
  const checkWidth = async () =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await button("New project").click();
  await page.getByLabel("Project name").fill("First project");
  await page.getByLabel("Organization alias").fill("Studio North");
  await page.getByLabel("Description").fill("Document the release checklist.");
  await page.getByLabel("Start date").fill("2026-04-02");
  const end = page.getByLabel("End date");
  await end.fill("2026-04-01");
  await button("Create project").click();
  assert.ok(await end.evaluate((input) => input.validity.rangeUnderflow));
  await end.fill("2026-05-01");
  await button("Create project").click();
  console.log("quick entry, time zone and private defaults");
  await page.clock.setFixedTime(new Date("2026-04-07T21:30:00Z"));
  const start = Date.now();
  await button("Quick entry").click();
  const form = page.getByRole("dialog");
  await form.getByPlaceholder("What did you work on?").fill("Review build");
  await form
    .getByPlaceholder("Add a short summary")
    .fill("Checked release notes");
  assert.equal(await form.getByLabel("Work date").inputValue(), "2026-04-08");
  assert.equal(await form.getByLabel("Sensitivity").inputValue(), "Private");
  await form.getByLabel("Hours").fill("0");
  await button("Save entry").click();
  await form.getByText(/Enter a duration/).waitFor();
  await form.getByLabel("Minutes").fill("35");
  await form.getByLabel("Technology tags").fill("PostgreSQL");
  await form.getByLabel("Technology tags").press("Enter");
  await page.setViewportSize({ width: 390, height: 844 });
  await checkWidth();
  await form.getByLabel("Task title").press("Control+Enter");
  await main.getByText("Review build").waitFor();
  await page.setViewportSize({ width: 1280, height: 720 });
  console.log("Quick entry milliseconds", Date.now() - start);
  assert.ok(Date.now() - start < 120000);
  console.log("dashboard summary, week selection, retries and mobile layout");
  await main.locator(".metric").getByText("35m").waitFor();
  await main.getByText("1 this week").waitFor();
  await main.getByText("PostgreSQL", { exact: true }).waitFor();
  await main
    .getByLabel("Project time distribution")
    .getByText("35m", { exact: true })
    .waitFor();
  await main.getByText("Apr 6 – Apr 12").waitFor();
  await page.route("**/api/dashboard/activity?*", (route) => route.abort(), {
    times: 1,
  });
  await button("Previous week").click();
  await button("Retry activity").click();
  await main.getByText("No hours logged for this period.").waitFor();
  await main.locator(".metric").getByText("35m").waitFor();
  await button("This week").click();
  await main.locator(".graph").getByText("Wed").waitFor();
  await page.setViewportSize({ width: 375, height: 812 });
  await checkWidth();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.route("**/api/dashboard/overview", (route) => route.abort(), {
    times: 1,
  });
  await page.reload();
  await button("Try again").click();
  await main.getByText("Review build").waitFor();
  await main.locator(".metric").getByText("35m").waitFor();
  assert.equal(dashboardEntryPages, 0);
  await projects.click();
  await page.waitForURL("**/projects");
  console.log("project search, status and duplicate handling");
  await button("New project").click();
  await page.getByLabel("Project name").fill("FIRST PROJECT");
  await button("Create project").click();
  await page.getByText("That project name is already in use.").waitFor();
  await button("Cancel").click();
  const search = page.getByLabel("Search projects");
  const status = page.getByLabel("Filter by status");
  const first = main.getByRole("link", { name: /First project/ });
  await search.fill("STUDIO");
  await first.waitFor();
  await capture(page, "projects");
  await status.selectOption("Completed");
  await page.getByText("No matching projects").waitFor();
  await button("Clear filters").click();
  await search.fill("checklist");
  await first.waitFor();
  await checkWidth();
  console.log("project details and linked entry protection");
  await first.click();
  await page.waitForURL("**/projects/*");
  const detailUrl = page.url();
  await main.getByText("Logged work").waitFor();
  await main
    .getByRole("region", { name: "Project timeline" })
    .getByText("Review build")
    .waitFor();
  await capture(page, "project");
  assert.ok(await button("Delete project").isDisabled());
  await projects.click();
  assert.equal(await search.inputValue(), "checklist");
  await button("Clear search").click();
  await first.click();
  await button("View entries").click();
  await main.getByText("Review build").waitFor();
  await checkWorkEntries({
    page,
    button,
    main,
    checkWidth,
    origin,
    projectId: detailUrl.split("/").pop(),
  });
  await projects.click();
  assert.equal(await search.inputValue(), "");
  console.log("detail retry, reload and mobile editing");
  await page.route("**/api/projects/*", (route) => route.abort(), { times: 1 });
  await first.click();
  await button("Try again").click();
  await main.getByText("Logged work").waitFor();
  await page.getByLabel("Switch theme").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await main.getByText("Document the release checklist.").waitFor();
  await checkWidth();
  await button("Edit project").click();
  await page.getByLabel("Project name").fill("Release tooling");
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("OnHold");
  assert.ok(
    await page
      .getByRole("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await button("Save changes").click();
  await main.getByText("On hold").waitFor();
  await page.reload();
  await main.getByRole("heading", { name: "Release tooling" }).waitFor();
  await page.locator("header").getByRole("link", { name: "Projects" }).click();
  const row = main.getByRole("link", { name: /Release tooling/ });
  await row.getByText("On hold").waitFor();
  await checkWidth();
  console.log("mobile archive and delete confirmation");
  await button("Actions for Release tooling").click();
  await page.getByRole("menuitem", { name: "Archive project" }).click();
  await button("Confirm archive").click();
  await row.getByText("Archived").waitFor();
  await page.reload();
  await status.selectOption("Archived");
  await row.getByText("Archived").waitFor();
  await row.click();
  await button("Delete project").click();
  await button("Cancel").click();
  await button("Delete project").click();
  await button("Confirm deletion").click();
  await page.getByText("No projects yet").waitFor();
  console.log("missing project and tablet create from listing");
  await page.goto(detailUrl);
  await page.getByText("Project not found.").waitFor();
  await page.getByRole("link", { name: "Back to projects" }).click();
  await page.setViewportSize({ width: 768, height: 1024 });
  await button("New project").click();
  await page.getByLabel("Project name").fill("Tablet project");
  await button("Create project").click();
  await button("Actions for Tablet project").waitFor();
  await checkWidth();
  await button("Actions for Tablet project").click();
  await page.getByRole("menuitem", { name: "Delete project" }).click();
  await button("Confirm deletion").click();
  await page.getByText("No projects yet").waitFor();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("link", { name: "Dashboard" }).click();
  await main.getByText("No work entries yet.").waitFor();

  console.log("profile and logout");
  await page.getByLabel("Profile menu").click();
  await page.getByRole("menu").getByText("demo@example.invalid").waitFor();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await page.waitForURL("**/login");
  assert.ok(
    calls.some(([path, status]) => path.endsWith("/logout") && status === 204),
  );
  assert.ok(
    calls.filter(([path, status]) => path.endsWith("/csrf") && status === 200)
      .length >= 3,
  );
  await page.goto(origin + "dashboard");
  await page.waitForURL("**/login");

  console.log("session expiration");
  await email.fill("demo@example.invalid");
  await pass.fill(password);
  await signIn.click();
  await page.getByText("Weekly activity").waitFor();
  await page.context().clearCookies();
  checkingExpired = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page.getByText("Your session expired. Sign in again.").waitFor();
  checkingExpired = false;

  console.log("offline recovery");
  await page.route("**/api/auth/me", (route) => route.abort(), { times: 1 });
  await page.reload();
  await page.getByRole("button", { name: "Try again" }).click();
  await email.waitFor();
  assert.equal(pageErrors, 0);
  console.log(
    "Diagnostics",
    JSON.stringify({
      responses,
      cancelled,
      injected,
      resourceErrors,
      pageErrors,
      faults,
    }),
  );
  assert.equal(injected, 8);
  assert.deepEqual(faults, []);
} catch (error) {
  // Include only the test location. Browser error text may contain form values.
  console.log(
    error.stack?.match(
      /(?:entry|auth|reports|export)\.playwright\.mjs:\d+:\d+/,
    )?.[0] ?? "Browser test failed",
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  await vite.close();
}
