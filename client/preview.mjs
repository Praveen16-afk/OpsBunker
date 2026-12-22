import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.log(e.message));
  page.setDefaultTimeout(4500);
  // Visual fixtures only. The auth.playwright test uses the actual Identity API.
  const profile = {
    id: "preview",
    email: "praveen@example.invalid",
    displayName: "Praveen",
    timeZone: "Asia/Kolkata",
    theme: "dark",
    workingDays: [1, 2, 3, 4, 5],
    updatedAt: "2026-12-21T00:00:00Z",
  };
  await page.route("**/api/auth/me", (route) =>
    route.fulfill({ json: profile }),
  );
  await page.route("**/api/auth/csrf", (route) =>
    route.fulfill({ json: { requestToken: "preview" } }),
  );
  await page.route("**/api/settings", (route) => {
    if (route.request().method() === "PUT")
      Object.assign(profile, route.request().postDataJSON());
    return route.fulfill({
      json: {
        ...profile,
        userId: profile.id,
        accountCreatedAt: profile.updatedAt,
      },
    });
  });
  const project = {
    id: "12345678-1234-1234-1234-123456789abc",
    name: "Preview project",
    status: "Active",
    startDate: "2026-12-01",
    createdAt: "2026-12-01T12:00:00Z",
    updatedAt: "2026-12-01T12:00:00Z",
  };
  await page.route("**/api/projects**", (route) =>
    route.fulfill({
      json: route.request().url().endsWith(project.id)
        ? project
        : { items: [project], total: 1, page: 1, pageSize: 100 },
    }),
  );
  await page.route(/\/api\/(entries|tags)\?/, (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 100 } }),
  );
  // Keep the standalone empty-workspace screenshot fixture offline.
  const weekStart = "2026-12-21";
  await page.route("**/api/dashboard/overview", (route) =>
    route.fulfill({
      json: {
        today: weekStart,
        weekStart,
        todayMinutes: 0,
        weekMinutes: 0,
        monthMinutes: 0,
        totalEntries: 0,
        entriesThisWeek: 0,
        activeProjects: 1,
        entriesWithEvidence: 0,
        evidenceCoveragePercentage: 0,
        recentEntries: [],
        technologyUsage: [],
        projectDistribution: [],
      },
    }),
  );
  await page.route("**/api/dashboard/activity**", (route) =>
    route.fulfill({
      json: {
        weekStart,
        weekEnd: "2026-12-27",
        days: Array.from({ length: 7 }, (_, i) => ({
          date: "2026-12-" + (21 + i),
          minutes: 0,
          entryCount: 0,
          isWorkingDay: i < 5,
        })),
      },
    }),
  );
  await page.goto("http://127.0.0.1:5174/dashboard");
  await page.getByText("Weekly activity").waitFor();
  await page.evaluate(() => document.fonts.ready);
  async function capture(name, width, height) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(550);
    console.log(
      name,
      await page.evaluate(() => document.documentElement.scrollWidth),
    );
    await page.screenshot({
      path: "../design/screenshots/" + name + ".png",
      fullPage: !["navigation", "quick-entry"].includes(name),
    });
  }
  await capture("desktop", 1440, 960);
  await page.getByRole("button", { name: "Quick entry" }).click();
  await capture("quick-entry", 1440, 960);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(350);
  await page.getByLabel("Switch theme").click();
  await capture("light", 1280, 900);
  await page.getByLabel("Switch theme").click();
  await page.getByLabel("Toggle sidebar").click();
  await capture("collapsed", 1200, 900);
  await capture("tablet", 768, 1024);
  await capture("mobile", 390, 844);
  await page.getByLabel("Open navigation").click();
  await capture("navigation", 390, 844);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.keyboard.press("Control+k");
  await page
    .getByPlaceholder("Search entries, projects or actions…")
    .fill("Preview project");
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Preview project" }).waitFor();
  await page.getByLabel("Open navigation").click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Dashboard" })
    .click();
  await page.getByRole("button", { name: "Quick entry" }).click();
  await page.getByPlaceholder("What did you work on?").fill("Prototype test");
  await page.getByPlaceholder("Add a short summary").fill("Synthetic only");
  await page.getByRole("button", { name: "Cancel" }).click();
  console.log("command search and form preview passed");
} finally {
  await browser.close();
}
