// Site-wide events that embed.js does not send (it sends page views, page
// leaves and cta_clicked). Everything here needs Accept all and a loaded
// PostHog, and is dropped otherwise. Events carry no text, no query string
// and no form value.
type Ph = {
  __loaded?: boolean;
  capture: (name: string, props?: object) => void;
  set_config?: (config: object) => void;
};

const posthog = () => (window as unknown as { posthog?: Ph }).posthog;
const accepted = () =>
  /(?:^|; )wusool_analytics_consent=all(?:;|$)/.test(document.cookie);
const ready = () => (accepted() && posthog()?.__loaded ? posthog() : undefined);

// Analytics must never break the page, so a failing PostHog call is swallowed.
export function siteEvent(name: string, props: object = {}) {
  try {
    ready()?.capture(name, props);
  } catch {
    /* ignore */
  }
}

// Dead clicks are PostHog's own detector. It is switched on here, after
// consent, because embed.js starts PostHog with it off. Element text and
// attributes are masked.
function startDeadClicks() {
  let tries = 0;
  const timer = setInterval(() => {
    const ph = ready();
    if (ph) {
      ph.set_config?.({
        capture_dead_clicks: true,
        mask_all_text: true,
        mask_all_element_attributes: true,
      });
    }
    if (ph || !accepted() || ++tries > 60) clearInterval(timer);
  }, 250);
}
if (accepted()) startDeadClicks();
window.addEventListener("wusool-consent", (e) => {
  if ((e as CustomEvent).detail?.choice === "all") startDeadClicks();
  else posthog()?.set_config?.({ capture_dead_clicks: false });
});

// Rage click: three clicks within a second and 30px. PostHog detects these
// only with full autocapture, which also records element text, so this sends
// the same $rageclick event on its own. The Frustrating pages box reads it.
let recent: { t: number; x: number; y: number }[] = [];
const host = (h: string) => h.replace(/^www\./, "");
const FILE = /\.(pdf|docx?|xlsx?|pptx?|zip|csv)$/i;

document.addEventListener(
  "click",
  (e) => {
    if (!e.isTrusted) return;
    const now = Date.now();
    recent = recent.filter((c) => now - c.t < 1000);
    recent.push({ t: now, x: e.clientX, y: e.clientY });
    if (
      recent.length >= 3 &&
      recent.every((c) => Math.hypot(c.x - e.clientX, c.y - e.clientY) < 30)
    ) {
      recent = [];
      siteEvent("$rageclick");
    }

    const a = (e.target as Element).closest?.("a[href]") as
      HTMLAnchorElement | null | undefined;
    if (!a || !/^https?:$/.test(a.protocol)) return;
    if (host(a.hostname) !== host(location.hostname))
      siteEvent("outbound_link_clicked", { domain: a.hostname });
    else if (FILE.test(a.pathname))
      siteEvent("file_downloaded", {
        path: a.pathname,
        ext: a.pathname.split(".").pop()?.toLowerCase(),
      });
  },
  true,
);
