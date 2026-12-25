import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

// Smoke-test a local Production publish. Never send synthetic auth requests to a live deployment.
const site = process.argv[2];
assert.match(
  site ?? "",
  /^https:\/\/127\.0\.0\.1:\d+$/,
  "Pass the temporary loopback HTTPS origin",
);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ ignoreHTTPSErrors: true });
  page.setDefaultTimeout(16000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.name));
  let probes = 0;
  let writes = 0;
  let validRequest = false;
  const marker = randomUUID();
  const get = (path) => page.request.get(site + path, { maxRedirects: 0 });
  for (const route of [
    "/",
    "/login",
    "/dashboard",
    "/reports",
    "/settings",
    "/entries",
    "/entries/new",
    "/entries/123/edit",
    "/projects",
    "/projects/123",
  ]) {
    const response = await get(route);
    assert.equal(response.status(), 200, route);
    assert.match(response.headers()["content-type"], /^text\/html/);
    assert.equal(response.headers()["cache-control"], "no-cache");
    assert.match(
      response.headers()["content-security-policy"],
      /frame-ancestors 'none'/,
    );
    assert.match(await response.text(), /id="root"/);
  }
  for (const path of [
    "/api",
    "/api/missing",
    "/assets/missing.js",
    "/projects/missing.js",
    "/scalar/v1",
    "/openapi/v1.json",
    "/appsettings.json",
  ]) {
    assert.equal((await get(path)).status(), 404, path);
  }
  assert.equal((await get("/api/health/live")).status(), 200);
  const me = await get("/api/auth/me");
  assert.equal(me.status(), 401);
  assert.match(me.headers()["cache-control"], /no-store/);
  const script = (await (await get("/")).text()).match(
    /src="(\/assets\/[^"]+\.js)"/,
  );
  assert(script);
  const bundle = await get(script[1]);
  assert.equal(bundle.status(), 200);
  assert.match(bundle.headers()["cache-control"], /immutable/);
  await page.route("**/*", async (route) => {
    const req = route.request();
    const { origin, pathname } = new URL(req.url());
    if (origin !== site) return route.abort();
    if (pathname === "/api/auth/me") {
      probes++;
      if (probes === 1) return route.fulfill({ status: 503 });
      if (probes === 2) return route.abort();
      return route.fulfill({ status: 401 });
    }
    if (pathname === "/api/auth/csrf") {
      return route.fulfill({
        json: { requestToken: marker },
        headers: {
          "Set-Cookie": `__Host-OpsBunker.Csrf=${marker}; Path=/; HttpOnly; Secure; SameSite=Lax`,
        },
      });
    }
    if (pathname === "/api/auth/login") {
      writes++;
      const h = await req.allHeaders();
      validRequest =
        req.method() === "POST" &&
        h["x-csrf-token"] === marker &&
        h.cookie?.includes("__Host-OpsBunker.Csrf=" + marker);
      return route.fulfill({ status: 503 });
    }
    if (pathname.startsWith("/api/")) return route.abort();
    return route.continue();
  });
  await page.goto(site + "/dashboard", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Try again" }).click();
  await page.getByLabel("Email address").fill("demo@example.invalid");
  assert.equal(probes, 3);
  await page.locator("#password").fill(randomUUID());
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.locator("#login-error").waitFor();
  assert.equal(writes, 1);
  assert(validRequest);
  assert.equal(await page.evaluate(() => document.cookie), "");
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [
    "theme",
  ]);
  assert.deepEqual(errors, []);
  console.log(
    "SPA fallback, cold-start retry, offline recovery, CSRF cookie/header, no POST replay and theme-only storage passed.",
  );
} finally {
  await browser.close();
}
