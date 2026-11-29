import { test, expect, type Page } from "@playwright/test";

// Each consent choice must behave as on the live site (PRD 9), without Clarity.

type Choice = "declined" | "cookies" | "all";
const COOKIE = "wusool_analytics_consent";

async function setup(page: Page) {
  // Stub the tools app bridge so the test needs no network.
  await page.route("https://tools.wusoolcapital.com/embed.js", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: "window.WusoolAnalytics = window.WusoolAnalytics || { calls: [], setConsent(g) { this.calls.push(g); } };",
    }),
  );
}

// Collects the wusool-consent event and messages posted to an iframe.
async function listen(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { events: unknown[]; msgs: unknown[] };
    w.events = [];
    w.msgs = [];
    window.addEventListener("wusool-consent", (e) =>
      w.events.push((e as CustomEvent).detail),
    );
    const f = document.createElement("iframe");
    document.body.appendChild(f);
    f.contentWindow?.addEventListener("message", (e) => w.msgs.push(e.data));
  });
}

const state = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as {
      dataLayer: unknown[][];
      WusoolAnalytics: { calls: boolean[] };
      events: unknown[];
      msgs: unknown[];
    };
    return {
      dataLayer: w.dataLayer.map((a) => [...a]),
      bridge: w.WusoolAnalytics.calls,
      events: w.events,
      msgs: w.msgs,
      storage: localStorage.getItem("wusool_analytics_consent"),
    };
  });

for (const choice of ["declined", "cookies", "all"] as Choice[]) {
  test(`"${choice}" sets the same cookie and consent signals as live`, async ({
    page,
    context,
  }) => {
    await setup(page);
    await page.goto("/");
    const banner = page.getByRole("dialog", { name: "Cookie choices" });
    await expect(banner).toBeVisible();
    await listen(page);

    const before = await state(page);
    expect(before.dataLayer[0]).toEqual([
      "consent",
      "default",
      {
        analytics_storage: "denied",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
        wait_for_update: 500,
      },
    ]);

    await banner.locator(`[data-consent="${choice}"]`).click();
    await expect(banner).toBeHidden();

    const cookie = (await context.cookies()).find((c) => c.name === COOKIE);
    expect(cookie?.value).toBe(choice);
    expect(cookie?.sameSite).toBe("Lax");
    expect(cookie?.secure).toBe(true);

    const s = await state(page);
    const all = choice === "all";
    expect(s.storage).toBe(all ? "granted" : "denied");
    expect(s.dataLayer).toContainEqual([
      "consent",
      "update",
      { analytics_storage: choice === "declined" ? "denied" : "granted" },
    ]);
    expect(s.bridge).toEqual([all]);
    const msg = { type: "wusool-consent", choice, version: "2026-10" };
    expect(s.events).toEqual([msg]);
    await expect.poll(async () => (await state(page)).msgs).toEqual([msg]);
  });
}

test("a returning visitor who accepted all gets no banner", async ({
  page,
  context,
  baseURL,
}) => {
  await setup(page);
  await context.addCookies([
    { name: COOKIE, value: "all", url: baseURL ?? "" },
  ]);
  await page.goto("/");
  await expect(
    page.getByRole("dialog", { name: "Cookie choices" }),
  ).toBeHidden();
  const s = await state(page);
  expect(
    (s.dataLayer[0] as [string, string, { analytics_storage: string }])[2]
      .analytics_storage,
  ).toBe("granted");
  expect(s.storage).toBe("granted");
});

test("Privacy choices reopens the banner", async ({
  page,
  context,
  baseURL,
}) => {
  await setup(page);
  await context.addCookies([
    { name: COOKIE, value: "declined", url: baseURL ?? "" },
  ]);
  await page.goto("/");
  const banner = page.getByRole("dialog", { name: "Cookie choices" });
  await expect(banner).toBeHidden();
  await page.getByRole("button", { name: "Privacy choices" }).click();
  await expect(banner).toBeVisible();
  await expect(banner.getByRole("button", { name: "Decline" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(banner).toBeHidden();
});
