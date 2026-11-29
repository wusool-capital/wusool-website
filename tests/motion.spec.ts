import { test, expect, type Page } from "@playwright/test";

// Landing pages share the motion: hero, scroll reveals and closing panel.
const pages = [
  "/",
  "/sell",
  "/buyers",
  "/team",
  "/careers",
  "/valuation-tool",
  "/deal-readiness-tool",
  "/benchmark",
];
const panels = ".hero .panel, .closing .panel";
// Full size: no scale set, or the end of a scale animation.
const fullSize = /^(none|1)$/;

const revealOpacities = (page: Page) =>
  page
    .locator(".reveal")
    .evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity));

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
      const opacities = await revealOpacities(page);
      expect(opacities.length).toBeGreaterThan(0);
      expect(opacities.every((o) => o === "1")).toBe(true);
    });
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });
  for (const path of pages)
    test(`${path} shows every part and does not move it`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator("h1")).toHaveCSS("opacity", "1");
      expect((await revealOpacities(page)).every((o) => o === "1")).toBe(true);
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
    await expect
      .poll(async () => (await revealOpacities(page)).every((o) => o === "1"))
      .toBe(true);
    await expect(page.locator(".closing .panel")).toHaveCSS("scale", fullSize);
  });
