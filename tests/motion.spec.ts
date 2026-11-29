import { test, expect, type Page } from "@playwright/test";

// Pages with the motion: every landing page, plus pages that share the hero,
// the closing panel, the card reveals or the disclosures.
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
  "/insights",
  "/insights/topic/sell-your-business",
  "/insights/gcc-padel-report-2026",
  "/reports",
  "/styleguide",
];
const panels = ".hero .panel, .closing .panel";
// Full size: no scale set, or the end of a scale animation.
const fullSize = /^(none|1)$/;

// Opacity of each rendered match. Parts that layout hides, such as the hero
// mocks on phones, are skipped, and so is off-screen content-visibility:
// auto content, where the browser pauses animations until it is in view.
const opacities = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluateAll((els) =>
      els
        .filter((e) => e.checkVisibility({ contentVisibilityAuto: true }))
        .map((e) => getComputedStyle(e).opacity),
    );
const allShown = async (page: Page, selector: string) =>
  (await opacities(page, selector)).every((o) => o === "1");

// Scrolls down half a screen at a time so every reveal enters the viewport.
// The end is read after each step, since content-visibility: auto sections
// grow the page as they render.
const scrollThrough = (page: Page) =>
  page.evaluate(async () => {
    const end = () => document.documentElement.scrollHeight - innerHeight;
    for (let y = 0; ; y += innerHeight / 2) {
      // Instant: the site scrolls smoothly, which the next step would cut off.
      scrollTo({ top: y, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 50));
      if (y >= end()) break;
    }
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

  test("an FAQ answer opens at once", async ({ page }) => {
    await page.goto("/");
    const item = page.locator(".faq details").nth(1);
    await item.scrollIntoViewIfNeeded();
    const h = await item.evaluate(async (d) => {
      const el = d as HTMLElement;
      el.querySelector("summary")?.click();
      await new Promise((r) => requestAnimationFrame(r));
      const first = el.offsetHeight;
      await new Promise((r) => setTimeout(r, 500));
      return { first, open: el.offsetHeight };
    });
    expect(h.first).toBe(h.open);
  });
});

for (const path of pages)
  test(`${path} settles every part in full after a scroll`, async ({
    page,
  }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveCSS("opacity", "1");
    await scrollThrough(page);
    // Every reveal fired, and every one on screen is fully shown.
    await expect(page.locator(".reveal:visible:not(.in)")).toHaveCount(0);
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

  // A part entering the screen runs the settle animation.
  const band = page.locator(".closing .band");
  await band.evaluate((e) =>
    e.scrollIntoView({ block: "center", behavior: "instant" }),
  );
  await expect
    .poll(() =>
      band.evaluate((e) =>
        e
          .getAnimations()
          .some((a) => (a as CSSAnimation).animationName === "settle"),
      ),
    )
    .toBe(true);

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
  // Layout heights over half a second after the click. At least one frame
  // falls between closed and open when the height animates.
  const h = await item.evaluate(async (d) => {
    const el = d as HTMLElement;
    const closed = el.offsetHeight;
    el.querySelector("summary")?.click();
    const seen: number[] = [];
    for (const start = performance.now(); performance.now() - start < 500;) {
      await new Promise((r) => requestAnimationFrame(r));
      seen.push(el.offsetHeight);
    }
    return { closed, seen, open: el.offsetHeight };
  });
  expect(h.open).toBeGreaterThan(h.closed);
  expect(h.seen.some((x) => x > h.closed && x < h.open)).toBe(true);
});

// One button of each kind: the shared Button, the consent banner, a tool.
const buttons = [
  { path: "/", css: ".btn", text: "Get Started" },
  { path: "/", css: "button", text: "Accept all" },
  { path: "/deal-readiness-tool", css: ".start", text: "" },
];
for (const b of buttons)
  test(`${b.css} ${b.text} on ${b.path} lifts on hover and presses on click`, async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "Touch screens have no hover.");
    await page.goto(b.path);
    const button = page
      .locator(`${b.css}:visible`, { hasText: b.text })
      .first();
    await button.hover();
    await expect(button).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, -1)");
    await expect(button).not.toHaveCSS("box-shadow", "none");
    await page.mouse.down();
    await expect(button).toHaveCSS(
      "transform",
      "matrix(0.97, 0, 0, 0.97, 0, 0)",
    );
    await expect(button).toHaveCSS("box-shadow", "none");
  });

test("partner quiz matches show, even before their cards scroll into view", async ({
  page,
}) => {
  await page.goto("/partners");
  const card = page.locator("[data-directory] [data-partner]").first();
  const pick = await card.evaluate((c) => ({
    need: (c as HTMLElement).dataset.category ?? "",
    size: ((c as HTMLElement).dataset.sizes ?? "").split(" ")[0],
    location: ((c as HTMLElement).dataset.locations ?? "").split(" ")[0],
  }));
  const choose = (css: string) =>
    page
      .locator("[data-quiz] label", { has: page.locator(css) })
      .first()
      .click();
  await page.locator("[data-quiz] summary").click();
  await choose(`input[name="need"][value="${pick.need}"]`);
  await choose(
    pick.size ? `input[value="${pick.size}"]` : 'input[name="size"]',
  );
  await choose(
    pick.location
      ? `input[value="${pick.location}"]`
      : 'input[name="location"]',
  );
  await choose('input[name="horizon"]');
  // As for a visitor who has not scrolled to the directory yet: its cards
  // have not revealed.
  await page
    .locator("[data-directory] [data-partner]")
    .evaluateAll((cards) => cards.forEach((c) => c.classList.remove("in")));
  await page.locator('[data-quiz] button[type="submit"]').click();
  const matches = page.locator("[data-quiz-list] [data-partner]");
  await expect(matches).not.toHaveCount(0);
  await expect
    .poll(() => allShown(page, "[data-quiz-list] [data-partner]"))
    .toBe(true);
});
