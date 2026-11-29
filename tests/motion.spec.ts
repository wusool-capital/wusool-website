import { test, expect, type Page } from "@playwright/test";

// Pages with the motion: every landing page, plus pages that share the hero
// or the closing panel.
const pages = [
  "/",
  "/sell",
  "/buyers",
  "/team",
  "/careers",
  "/valuation-tool",
  "/deal-readiness-tool",
  "/benchmark",
  "/industries/technology",
  "/partners",
  "/refer",
  "/styleguide",
];
const panels = ".hero .panel, .closing .panel";
// Full size: no scale set, or the end of a scale animation.
const fullSize = /^(none|1)$/;

// Opacity of each rendered match. Parts that layout hides, such as the hero
// mocks on phones, are skipped.
const opacities = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll((els) =>
      els
        .filter((e) => e.checkVisibility())
        .map((e) => getComputedStyle(e).opacity),
    );
const allShown = async (page: Page, selector: string) =>
  (await opacities(page, selector)).every((o) => o === "1");

// Scrolls down half a screen at a time so every reveal enters the viewport.
const scrollThrough = (page: Page) =>
  page.evaluate(async () => {
    const end = () => document.documentElement.scrollHeight - innerHeight;
    for (let y = 0; y < end(); y += innerHeight / 2) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 50));
    }
    scrollTo(0, end());
  });

test.describe("with JavaScript off", () => {
  test.use({ javaScriptEnabled: false });
  for (const path of pages)
    test(`${path} shows every part`, async ({ page }) => {
      await page.goto(path);
      expect((await opacities(page, ".reveal")).length).toBeGreaterThan(0);
      expect(await allShown(page, ".reveal")).toBe(true);
      await expect(page.locator("h1")).toHaveCSS("opacity", "1");
      await expect.poll(() => allShown(page, ".hero .visual > *")).toBe(true);
    });
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  for (const path of pages)
    test(`${path} shows every part and does not move it`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("h1")).toHaveCSS("opacity", "1");
      expect(await allShown(page, ".reveal")).toBe(true);
      await page.evaluate(() => scrollTo(0, innerHeight));
      for (const panel of await page.locator(panels).all())
        await expect(panel).toHaveCSS("scale", "none");
    });
});

for (const path of pages)
  test(`${path} settles every part in full after a scroll`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCSS("opacity", "1");
    await scrollThrough(page);
    await expect.poll(() => allShown(page, ".reveal")).toBe(true);
    await expect(page.locator(".closing .panel")).toHaveCSS("scale", fullSize);
  });

test("the motion runs: reveals settle, the hero recedes, the closing panel grows", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const scaleOf = (selector: string) =>
    page
      .locator(selector)
      .evaluate((e) => Number(getComputedStyle(e).scale.split(" ")[0]));

  // Halfway through the hero's exit it is smaller, and its mocks sit higher.
  await page.evaluate(() => scrollTo(0, innerHeight / 2));
  await expect.poll(() => scaleOf(".hero .panel")).toBeLessThan(1);
  if (!isMobile)
    await expect
      .poll(() =>
        page
          .locator(".hero .visual")
          .evaluate((e) =>
            parseFloat(getComputedStyle(e).translate.split(" ")[1] ?? "0"),
          ),
      )
      .toBeLessThan(0);

  // Revealed parts use the settle animation.
  await expect(page.locator(".reveal.in").first()).toHaveCSS(
    "animation-name",
    "settle",
  );

  // Just as the closing panel enters it is smaller than full size.
  const top = await page
    .locator(".closing .panel")
    .evaluate((e) => e.getBoundingClientRect().top + scrollY);
  await page.evaluate((y) => scrollTo(0, y - innerHeight + 40), top);
  await expect.poll(() => scaleOf(".closing .panel")).toBeLessThan(1);
});

test("an FAQ answer opens with a short animation", async ({ page }) => {
  await page.goto("/");
  const item = page.locator(".faq details").nth(1);
  await item.scrollIntoViewIfNeeded();
  const h = await item.evaluate(async (d) => {
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const height = () => d.getBoundingClientRect().height;
    const closed = height();
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    d.querySelector("summary")?.click();
    await frame();
    await frame();
    const mid = height();
    await wait(800);
    return { closed, mid, open: height() };
  });
  expect(h.mid).toBeGreaterThan(h.closed);
  expect(h.mid).toBeLessThan(h.open);
});

test("a button lifts on hover and presses down on click", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Touch screens have no hover.");
  await page.goto("/");
  const button = page
    .locator(".btn:visible", { hasText: "Get Started" })
    .first();
  await button.hover();
  await expect(button).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -1)");
  await expect(button).not.toHaveCSS("box-shadow", "none");
  await page.mouse.down();
  await expect(button).toHaveCSS("transform", "matrix(0.97, 0, 0, 0.97, 0, 0)");
  await expect(button).toHaveCSS("box-shadow", "none");
});
