// Publishing an insight with "Pin to top of /insights" ticked, or a report with
// "Pin to banner" ticked, unticks every other one, so the newest tick wins.
// Same rule as wusool-infra's article sync. Runs for every write path (Studio,
// API, the wusool-content skill).
import { documentEventHandler } from "@sanity/functions";
import { createClient, type SanityClient } from "@sanity/client";

export const PINS = { insights: "featured", report: "bannerPinned" } as const;
type PinType = keyof typeof PINS;
interface Pinned {
  _id: string;
  _type: PinType;
  _updatedAt: string;
}

// Query the raw perspective so open drafts are unticked too, otherwise
// publishing an old draft would re-pin it. The _updatedAt guard stops a late or
// retried run from unpinning a newer tick.
const pinnedQuery = (type: PinType) =>
  `*[_type == "${type}" && ${PINS[type]} == true` +
  ` && !(_id in [$id, "drafts." + $id]) && !(_id in path("versions.**"))` +
  ` && dateTime(_updatedAt) <= dateTime($pinnedAt)]._id`;

export async function unpinOthers(client: SanityClient, doc: Pinned) {
  const ids = await client.fetch<string[]>(
    pinnedQuery(doc._type),
    { id: doc._id.replace(/^drafts\./, ""), pinnedAt: doc._updatedAt },
    { perspective: "raw" },
  );
  if (!ids.length) return;
  const tx = client.transaction();
  for (const id of ids) tx.patch(id, { set: { [PINS[doc._type]]: false } });
  await tx.commit();
}

export const handler = documentEventHandler<Pinned>(
  async ({ context, event }) => {
    const client = createClient({
      ...context.clientOptions,
      apiVersion: "2026-02-27",
      useCdn: false,
    });
    await unpinOthers(client, event.data);
  },
);
