import { test, expect } from "@playwright/test";

// The report reader is a tools app iframe that takes seconds to fill. Its slot
// holds the report's first page until the iframe reports a full height.

const SLUG = "padel-in-the-gulf";

test("reader holds the cover until the report is tall enough", async ({
  page,
}) => {
  // Stands in for the tools app: a small shell height first, then the report.
  let release = () => {};
  const loaded = new Promise<void>((r) => (release = r));
  await page.route(
    "https://tools.wusoolcapital.com/report/**",
    async (route) => {
      await loaded;
      await route.fulfill({
        contentType: "text/html",
        body: `<script>
        parent.postMessage({ type: "wusool:height", height: 120 }, "*");
        window.report = () => parent.postMessage({ type: "wusool:height", height: 5000 }, "*");
      </script>`,
      });
    },
  );

  // Not "load": that waits for the held iframe.
  await page.goto(`/reports/${SLUG}`, { waitUntil: "domcontentloaded" });
  const reader = page.locator(".reader");
  const ghost = reader.locator(".ghost");
  await reader.scrollIntoViewIfNeeded();
  await expect(ghost.locator("img")).toBeVisible();
  expect(
    await ghost.evaluate((e: HTMLElement) => e.offsetHeight),
  ).toBeGreaterThan(300);

  release();
  const iframe = reader.locator("iframe");
  await expect(iframe).toHaveAttribute("style", /height: 120px/);
  await expect(ghost).toBeVisible();
  // The frame spans the cover, so it is on screen whenever the cover is.
  // Chrome pauses offscreen cross-origin frames and they stop reporting.
  const [frameBox, ghostBox] = await Promise.all([
    iframe.boundingBox(),
    ghost.boundingBox(),
  ]);
  expect(frameBox?.height).toBeGreaterThanOrEqual(ghostBox?.height ?? Infinity);

  const frame = page.frames().find((f) => f.url().includes("/report/"));
  if (!frame) throw new Error("report iframe missing");
  await frame.evaluate(() =>
    (window as unknown as { report(): void }).report(),
  );
  await expect(iframe).toHaveCSS("height", "5000px");
  await expect(ghost).toBeHidden();
});

const SCRIPT = "https://tools.wusoolcapital.com/report/10-main.js?v=16";

for (const path of [`/reports/${SLUG}`, "/insights/gcc-padel-report-2026"]) {
  test(`${path} warms the tools host`, async ({ page }) => {
    await page.goto(path);
    const head = page.locator("head");
    await expect(
      head.locator(
        'link[rel="preconnect"][href="https://tools.wusoolcapital.com"]',
      ),
    ).toHaveCount(1);
    // The iframe document is not reused from a prefetch, so it is not warmed.
    await expect(head.locator('link[href*="/report/?slug="]')).toHaveCount(0);
  });
}

test("insight page prefetches the report scripts", async ({ page }) => {
  await page.goto("/insights/gcc-padel-report-2026");
  await expect(
    page.locator(`head link[rel="prefetch"][href="${SCRIPT}"]`),
  ).toHaveCount(1);
});

test("report page preloads the report scripts", async ({ page }) => {
  await page.goto(`/reports/${SLUG}`);
  await expect(
    page.locator(`head link[rel="preload"][as="script"][href="${SCRIPT}"]`),
  ).toHaveCount(1);
});
