// Run: node --test schemas/validation.test.ts (from studio/)
import { test } from "node:test";
import assert from "node:assert/strict";
import { HTML_FILE_MAX_BYTES, htmlFileSize } from "./validation.ts";

function check(size: number | null, document: Record<string, unknown> = {}) {
  const calls: { query: string; params: unknown }[] = [];
  const client = {
    fetch: async (query: string, params: unknown) => {
      calls.push({ query, params });
      return size;
    },
  };
  const context = { document, getClient: () => client };
  const file = { asset: { _ref: "file-abc-html", _type: "reference" } };
  return {
    result: htmlFileSize(file as never, context as never),
    calls,
  };
}

test("a file at the limit passes", async () => {
  const { result, calls } = check(HTML_FILE_MAX_BYTES);
  assert.equal(await result, true);
  assert.deepEqual(calls, [
    { query: "*[_id == $ref][0].size", params: { ref: "file-abc-html" } },
  ]);
});

test("one byte over the limit fails and never reads as 20 MB", async () => {
  const { result } = check(HTML_FILE_MAX_BYTES + 1);
  assert.equal(
    await result,
    "HTML bundle is 20.1 MB, the most is 20 MB. Export it with smaller images.",
  );
});

test("the message shows the size to one decimal", async () => {
  assert.match(String(await check(24_300_000).result), /is 24\.3 MB/);
});

test("a blank html field still checks the file, as the tools app does", async () => {
  const { result } = check(HTML_FILE_MAX_BYTES + 1, { html: "  " });
  assert.match(String(await result), /is 20\.1 MB/);
});

test("no file, a rich text report or an old html page skips the check", async () => {
  const empty = htmlFileSize(undefined, {
    document: {},
    getClient: () => assert.fail("fetched"),
  } as never);
  assert.equal(await empty, true);
  for (const document of [{ bodyFormat: "rich" }, { html: "<p>page</p>" }]) {
    const { result, calls } = check(HTML_FILE_MAX_BYTES + 1, document);
    assert.equal(await result, true);
    assert.equal(calls.length, 0);
  }
});
