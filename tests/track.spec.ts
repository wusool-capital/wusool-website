import { test, expect, type Page } from "@playwright/test";
import { completeTool } from "./helpers";

// Funnel events from the readiness tool. embed.js loads PostHog in production;
// here a stub records what the page sends, so this checks consent gating and
// the event shape, not PostHog.

type Call = [string, Record<string, string>];
// The lead bodies the page posted, to compare their submission id with the events'.
const posted: { submission_id?: string }[] = [];

async function setup(page: Page, choice?: string, baseURL = "") {
  posted.length = 0;
  if (choice)
    await page
      .context()
      .addCookies([
        { name: "wusool_analytics_consent", value: choice, url: baseURL },
      ]);
  await page.addInitScript(() => {
    const w = window as unknown as {
      posthog: object;
      calls: Call[];
      replay: string[];
    };
    w.calls = [];
    w.replay = [];
    w.posthog = {
      __loaded: true,
      set_config: () => w.replay.push("config"),
      startSessionRecording: () => w.replay.push("start"),
      stopSessionRecording: () => w.replay.push("stop"),
      capture: (n: string, p: Record<string, string>) => w.calls.push([n, p]),
    };
  });
  // The lead call succeeds; the body is not rendered, so the tool shows its error panel.
  await page.route(
    (u) => u.hostname !== "localhost" && u.pathname === "/readiness/score",
    (route) => {
      if (route.request().method() === "POST")
        posted.push(route.request().postDataJSON());
      return route.fulfill({
        status: 200,
        headers: { "access-control-allow-origin": "*" },
        contentType: "application/json",
        body: "{}",
      });
    },
  );
}

const calls = (page: Page) =>
  page.evaluate(() => (window as unknown as { calls: Call[] }).calls);
const replay = (page: Page) =>
  page.evaluate(() => (window as unknown as { replay: string[] }).replay);
const names = async (page: Page) => (await calls(page)).map((c) => c[0]);

const finish = (page: Page) =>
  completeTool(
    page,
    "[data-readiness]",
    '[data-go="1"]:visible, .btn--next:visible',
    "[data-results], [data-failed]",
  );

test("after Accept all the tool sends its funnel, with only tool, language and step", async ({
  page,
  baseURL,
}) => {
  await setup(page, "all", baseURL);
  await page.goto("/deal-readiness-tool");
  await finish(page);
  await expect.poll(() => names(page)).toContain("tool_completed");
  const got = await names(page);
  expect((await replay(page)).filter((r) => r === "start")).toEqual(["start"]);
  expect(got[0]).toBe("tool_opened");
  expect(got).toContain("tool_started");
  expect(got).toContain("tool_step_completed");
  // The names the old readiness tool sent: section-1 to section-5, none for the intro.
  const steps = (await calls(page))
    .filter((c) => c[0] === "tool_step_completed")
    .map((c) => c[1].step);
  expect(steps).toEqual([1, 2, 3, 4, 5].map((n) => `section-${n}`));
  // Every event carries the id of the lead that was posted, so a funnel joins to its lead.
  expect(posted).toHaveLength(1);
  const id = posted[0].submission_id;
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  for (const [, props] of await calls(page))
    expect(props.submission_id).toBe(id);
  expect(got.filter((n) => n === "tool_completed")).toHaveLength(1);
  for (const [, props] of await calls(page)) {
    expect(
      Object.keys(props).every((k) =>
        ["tool", "language", "step", "submission_id"].includes(k),
      ),
    ).toBe(true);
    expect(props.tool).toBe("readiness");
  }
});

for (const choice of ["declined", "cookies"]) {
  test(`"${choice}" sends no events`, async ({ page, baseURL }) => {
    await setup(page, choice, baseURL);
    await page.goto("/deal-readiness-tool");
    await finish(page);
    expect(await calls(page)).toEqual([]);
    expect(await replay(page)).toEqual([]);
  });
}

test("a first-time visitor's events wait for the banner: sent on Accept all", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/deal-readiness-tool");
  expect(await calls(page)).toEqual([]);
  await page.locator('[data-consent="all"]').click();
  await expect.poll(() => names(page)).toContain("tool_opened");
  // The banner click is not the visitor starting the tool.
  expect(await names(page)).not.toContain("tool_started");
});

test("a first-time visitor's events are dropped on Decline", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/deal-readiness-tool");
  await page.locator('[data-consent="declined"]').click();
  await finish(page);
  expect(await calls(page)).toEqual([]);
  expect(await replay(page)).not.toContain("start");
});
