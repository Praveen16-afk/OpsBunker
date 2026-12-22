import assert from "node:assert/strict";

// Only the synthetic Kestrel workflow calls this helper.
export async function capture(page, name) {
  const initial = page.viewportSize();
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator("[data-sonner-toast]")
    .first()
    .waitFor({ state: "hidden" });
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate((name) => {
      if (name === "evidence")
        document
          .querySelector('[aria-label="Evidence references"]')
          ?.scrollIntoView({ block: "center" });
      else window.scrollTo(0, 0);
    }, name);
    await page.waitForTimeout(320);
    const audit = await page.evaluate(() => {
      const visible = [
        ...document.querySelectorAll("button,input,select,textarea,a[href]"),
      ].filter((e) => e.getClientRects().length);
      const unlabeled = visible
        .filter(
          (e) =>
            !(
              e.textContent?.trim() ||
              e.getAttribute("aria-label") ||
              e.getAttribute("aria-labelledby") ||
              e.labels?.length ||
              e.title
            ),
        )
        .map((e) => e.tagName + "." + e.classList[0]);
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        unlabeled,
      };
    });
    await page.screenshot({
      path: `../design/screenshots/mvp-${name}-${width}x${height}.png`,
      animations: "disabled",
    });
    if (audit.overflow > 0 || audit.unlabeled.length)
      console.log(name, width, JSON.stringify(audit));
    assert.ok(audit.overflow <= 0 && audit.unlabeled.length === 0);
  }
  await page.setViewportSize(initial);
}
