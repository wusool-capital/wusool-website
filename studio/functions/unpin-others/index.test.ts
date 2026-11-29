// Run: node --test functions/unpin-others/index.test.ts (from studio/)
import { test } from "node:test";
import assert from "node:assert/strict";
import { unpinOthers, PINS } from "./index.ts";

function fakeClient(ids: string[]) {
  const calls = {
    query: "",
    params: {} as Record<string, unknown>,
    patched: [] as unknown[],
  };
  const client = {
    fetch: async (query: string, params: Record<string, unknown>) => {
      calls.query = query;
      calls.params = params;
      return ids;
    },
    transaction: () => {
      const tx = {
        patch: (id: string, op: unknown) => (calls.patched.push([id, op]), tx),
        commit: async () => undefined,
      };
      return tx;
    },
  };
  return { client, calls };
}

test("insights pin unticks the others, drafts included", async () => {
  const { client, calls } = fakeClient(["a", "drafts.b"]);
  await unpinOthers(client as never, {
    _id: "x",
    _type: "insights",
    _updatedAt: "2026-01-01T00:00:00Z",
  });
  assert.match(calls.query, /_type == "insights" && featured == true/);
  assert.match(calls.query, /!\(_id in \[\$id, "drafts\." \+ \$id\]\)/);
  assert.match(calls.query, /versions\.\*\*/);
  assert.match(calls.query, /dateTime\(_updatedAt\) <= dateTime\(\$pinnedAt\)/);
  assert.deepEqual(calls.params, { id: "x", pinnedAt: "2026-01-01T00:00:00Z" });
  assert.deepEqual(calls.patched, [
    ["a", { set: { featured: false } }],
    ["drafts.b", { set: { featured: false } }],
  ]);
});

test("report pin uses bannerPinned", async () => {
  const { client, calls } = fakeClient(["r1"]);
  await unpinOthers(client as never, {
    _id: "drafts.y",
    _type: "report",
    _updatedAt: "2026-01-01T00:00:00Z",
  });
  assert.match(calls.query, /_type == "report" && bannerPinned == true/);
  assert.equal(calls.params.id, "y");
  assert.deepEqual(calls.patched, [["r1", { set: { bannerPinned: false } }]]);
});

test("nothing else pinned means no write", async () => {
  const { client, calls } = fakeClient([]);
  await unpinOthers(client as never, {
    _id: "x",
    _type: "insights",
    _updatedAt: "2026-01-01T00:00:00Z",
  });
  assert.equal(calls.patched.length, 0);
});

test("only the two pin types are known", () => {
  assert.deepEqual(Object.keys(PINS).sort(), ["insights", "report"]);
});
