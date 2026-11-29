// Report first-page previews, copied from Sanity at build so the report page
// loads its main image from our own domain (no extra connection on mobile).
// "<slug>.webp" is 600px wide for the hero; "<slug>-1200.webp" backs the
// reader placeholder, which is drawn at the report's full width.
import type { APIRoute } from "astro";
import { query, imageUrl } from "../../lib/sanity";

export async function getStaticPaths() {
  const reports = await query<{ slug: string; ref?: string }[]>(
    `*[_type == "report"]{"slug": slug.current, "ref": preview.asset._ref}`,
  );
  return reports
    .filter((r) => r.ref)
    .flatMap((r) => [
      { params: { slug: r.slug }, props: { ref: r.ref, width: 600 } },
      {
        params: { slug: `${r.slug}-1200` },
        props: { ref: r.ref, width: 1200 },
      },
    ]);
}

export const GET: APIRoute = async ({ props }) => {
  const res = await fetch(
    `${imageUrl(props.ref as string, props.width as number, undefined, "webp")}&q=70`,
  );
  if (!res.ok) throw new Error(`Sanity preview image: ${res.status}`);
  return new Response(await res.arrayBuffer(), {
    headers: { "Content-Type": "image/webp" },
  });
};
