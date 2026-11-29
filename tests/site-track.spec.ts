import { test, expect, type Page } from "@playwright/test";

// Site-wide events. A stub stands in for PostHog, so this checks consent gating
// and what each event carries, not PostHog itself.

type Call = [string, Record<string, unknown>];

async function setup(page: Page, choice: string, baseURL = "") {
  await page
    .context()
    .addCookies([
      { name: "wusool_analytics_consent", value: choice, url: baseURL },
    ]);
  await page.addInitScript(() => {
    const w = window as unknown as {
      posthog: object;
      calls: Call[];
      config: object[];
    };
    w.calls = [];
    w.config = [];
    w.posthog = {
      __loaded: true,
      capture: (n: string, p: Record<string, unknown>) => w.calls.push([n, p]),
      set_config: (c: object) => w.config.push(c),
    };
  });
  await page.goto("/");
  // Links that would leave the page stay put, after the site's own click handler has run.
  await page.evaluate(() => {
    for (const href of [
      "https://example.com/page?secret=1",
      "/files/report.pdf?name=jo",
    ]) {
      const a = document.createElement("a");
      a.href = href;
      a.textContent = href;
      a.className = "probe";
      a.addEventListener("click", (e) => e.preventDefault());
      document.body.prepend(a);
    }
  });
}

// A blank block no link sits on, so clicks on it are only clicks.
async function neutralSpot(page: Page) {
  await page.evaluate(() => {
    const d = document.createElement("div");
    d.id = "spot";
    d.textContent = "spot";
    document.body.prepend(d);
  });
  const box = await page.locator("#spot").boundingBox();
  return { x: (box?.x ?? 0) + 3, y: (box?.y ?? 0) + 3 };
}

const calls = (page: Page) =>
  page.evaluate(() => (window as unknown as { calls: Call[] }).calls);
const config = (page: Page) =>
  page.evaluate(() => (window as unknown as { config: object[] }).config);

test("after Accept all: dead clicks on, outbound and file clicks counted without query strings", async ({
  page,
  baseURL,
}) => {
  await setup(page, "all", baseURL);
  await expect
    .poll(() => config(page))
    .toContainEqual(expect.objectContaining({ capture_dead_clicks: true }));
  await page.locator("a.probe", { hasText: "example.com" }).click();
  await page.locator("a.probe", { hasText: ".pdf" }).click();
  expect(await calls(page)).toEqual([
    ["outbound_link_clicked", { domain: "example.com" }],
    ["file_downloaded", { path: "/files/report.pdf", ext: "pdf" }],
  ]);
});

test("three quick clicks in one spot send $rageclick once", async ({
  page,
  baseURL,
}) => {
  await setup(page, "all", baseURL);
  const spot = await neutralSpot(page);
  for (let i = 0; i < 3; i++) await page.mouse.click(spot.x, spot.y);
  expect((await calls(page)).map((c) => c[0])).toEqual(["$rageclick"]);
});

for (const choice of ["declined", "cookies"]) {
  test(`"${choice}" sends no site events and turns nothing on`, async ({
    page,
    baseURL,
  }) => {
    await setup(page, choice, baseURL);
    await page.locator("a.probe", { hasText: "example.com" }).click();
    const spot = await neutralSpot(page);
    for (let i = 0; i < 3; i++) await page.mouse.click(spot.x, spot.y);
    expect(await calls(page)).toEqual([]);
    expect(await config(page)).toEqual([]);
  });
}
