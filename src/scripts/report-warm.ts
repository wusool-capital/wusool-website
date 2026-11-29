// Prefetches the report reader's static files when a visitor shows intent on
// a report link, so the iframe on the report page opens warm. Bundled with
// Base's script, so it costs no request of its own.
import { REPORT_SHELL, TOOLS } from "../lib/report-shell";

// ReportWarm already preloads these on report pages.
if (!location.pathname.startsWith("/reports/")) {
  const reportPath = /^\/reports\/[^/]+/;
  let warmed = false;
  const warm = (event: Event) => {
    if (warmed) return;
    const href = (event.target as Element).closest?.("a")?.getAttribute("href");
    if (!href) return;
    const url = new URL(href, location.href);
    const sameSite =
      url.host === location.host || url.host === "www.wusoolcapital.com";
    if (!sameSite || !reportPath.test(url.pathname)) return;
    warmed = true;
    for (const path of [...REPORT_SHELL.styles, ...REPORT_SHELL.scripts]) {
      const link = document.createElement("link");
      link.rel = "prefetch";
      link.href = TOOLS + path;
      document.head.append(link);
    }
  };
  for (const type of ["pointerover", "focusin", "touchstart"]) {
    document.addEventListener(type, warm, { passive: true });
  }
}
