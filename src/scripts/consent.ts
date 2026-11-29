// Consent banner logic, ported from the live site. See ConsentBanner.astro.
type Choice = "declined" | "cookies" | "all";
type Fn = (...args: unknown[]) => void;
const w = window as unknown as {
  dataLayer: unknown[];
  gtag?: Fn;
  WusoolAnalytics?: { setConsent?: (granted: boolean) => void };
  wusoolConsent?: unknown;
};

const NAME = "wusool_analytics_consent";
const VERSION = "2026-10";
const banner = document.getElementById("cookie-banner") as HTMLElement;

const get = () =>
  (document.cookie.match(new RegExp(`(?:^|; )${NAME}=([^;]+)`)) ?? [])[1] ?? "";
const remember = (granted: boolean) => {
  try {
    localStorage.setItem(NAME, granted ? "granted" : "denied");
  } catch {
    /* storage blocked */
  }
};

// Defaults, as on the live site.
w.dataLayer = w.dataLayer || [];
const gtag: Fn =
  w.gtag ||
  function (...args: unknown[]) {
    w.dataLayer.push(args);
  };
w.gtag = gtag;
const initial = get();
try {
  if (initial) remember(initial === "all");
  else localStorage.removeItem(NAME);
} catch {
  /* storage blocked */
}
gtag("consent", "default", {
  analytics_storage:
    initial === "all" || initial === "cookies" ? "granted" : "denied",
  ad_storage: "denied",
  ad_user_data: "denied",
  ad_personalization: "denied",
  wait_for_update: 500,
});
function set(v: Choice) {
  const domain = location.hostname.includes("wusoolcapital.com")
    ? ";domain=.wusoolcapital.com"
    : "";
  document.cookie = `${NAME}=${v};path=/;max-age=31536000;SameSite=Lax;Secure${domain}`;
  remember(v === "all");
  gtag("consent", "update", {
    analytics_storage: v === "all" || v === "cookies" ? "granted" : "denied",
  });
  // PostHog replay is bundled with its events, so only Accept all turns it on.
  w.WusoolAnalytics?.setConsent?.(v === "all");
  const msg = { type: "wusool-consent", choice: v, version: VERSION };
  document.querySelectorAll("iframe").forEach((f) => {
    try {
      f.contentWindow?.postMessage(msg, "*");
    } catch {
      /* cross-origin frame gone */
    }
  });
  window.dispatchEvent(new CustomEvent("wusool-consent", { detail: msg }));
}

// Opens the banner and moves focus to the first choice.
const openBanner = () => {
  banner.hidden = false;
  banner.querySelector<HTMLButtonElement>("[data-consent]")?.focus();
};
w.wusoolConsent = { get, version: VERSION, open: openBanner };
banner.querySelectorAll<HTMLButtonElement>("[data-consent]").forEach((btn) =>
  btn.addEventListener("click", () => {
    set(btn.dataset.consent as Choice);
    banner.hidden = true;
  }),
);
document.addEventListener("click", (e) => {
  const a = (e.target as Element).closest(
    'a[href="#privacy-choices"],[data-privacy-choices]',
  );
  if (!a) return;
  e.preventDefault();
  openBanner();
});
// Escape closes a reopened banner; a first-time visitor still has to choose.
banner.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && get()) banner.hidden = true;
});
// The banner is visible in the HTML; from here this script controls it.
banner.hidden = !!initial;
document.documentElement.classList.remove("consented");

export {};
