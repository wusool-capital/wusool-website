import { test, expect } from "@playwright/test";

// Intent on a report link prefetches the report reader's files once, so the
// iframe on the report page opens warm.

const TOOLS = "https://tools.wusoolcapital.com";

test("focusing a report link prefetches the report reader once", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/reports");
  const reader = page.locator(
    `head link[rel="prefetch"][href="${TOOLS}/report/10-main.js?v=16"]`,
  );
  await expect(reader).toHaveCount(0);

  const link = page.locator('a[href^="/reports/"]:visible').first();
  await link.focus();
  await expect(reader).toHaveCount(1);
  await link.blur();
  await link.focus();
  await expect(reader).toHaveCount(1);
  expect(errors.filter((e) => e.includes("Content Security Policy"))).toEqual(
    [],
  );
});
