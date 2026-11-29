// Prefetches a modal form's files when a visitor shows intent (hover, focus
// or touch on its button), so the iframe embed.js builds on click opens warm.
// Bundled with Base's script, so it costs no request of its own.
const TOOLS = "https://tools.wusoolcapital.com";
// Copied from each form page on the tools app. When it bumps a ?v=, that
// file is not warmed until this list is updated. Nothing breaks. The page
// HTML is left out: Chrome does not reuse a prefetch for an iframe document.
const SHELLS: Record<string, string[]> = {
  "get-started": [
    "/get-started/00-styles.css?v=1",
    "/get-started/10-main.js?v=2",
    "/shared/submission-id.js?v=1",
    "/shared/analytics.js?v=6",
    "/shared/height.js?v=3",
  ],
  buyers: [
    "/buyers/00-styles.css?v=2",
    "/buyers/10-main.js?v=4",
    "/shared/submission-id.js?v=1",
    "/shared/analytics.js?v=6",
    "/shared/height.js?v=3",
  ],
};
const warmed = new Set<string>();
const warm = (event: Event) => {
  const form = (event.target as Element)
    .closest?.("[data-form]")
    ?.getAttribute("data-form");
  if (!form || !SHELLS[form] || warmed.has(form)) return;
  warmed.add(form);
  for (const path of SHELLS[form]) {
    const link = document.createElement("link");
    link.rel = "prefetch";
    link.href = TOOLS + path;
    document.head.append(link);
  }
};
for (const type of ["pointerover", "focusin", "touchstart"]) {
  document.addEventListener(type, warm, { passive: true });
}
