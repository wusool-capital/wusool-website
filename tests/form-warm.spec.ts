import { test, expect } from "@playwright/test";

// Intent on a modal form button prefetches that form's files once, so the
// embed.js iframe built on click opens warm.

const TOOLS = "https://tools.wusoolcapital.com";

for (const form of ["get-started", "buyers"]) {
  test(`focusing a ${form} button prefetches its form once`, async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(form === "buyers" ? "/buyers" : "/sell");
    const shell = page.locator(
      `head link[rel="prefetch"][href^="${TOOLS}/${form}/10-main.js"]`,
    );
    await expect(shell).toHaveCount(0);

    const button = page.locator(`[data-form="${form}"]:visible`).first();
    await button.focus();
    await expect(shell).toHaveCount(1);
    await button.blur();
    await button.focus();
    await expect(shell).toHaveCount(1);
    expect(errors.filter((e) => e.includes("Content Security Policy"))).toEqual(
      [],
    );
  });
}
