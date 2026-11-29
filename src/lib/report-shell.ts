// The tools app report reader's static files, warmed before the iframe needs
// them. Copied from its /report/ page: when it bumps a ?v=, that file is not
// warmed until this list is updated. Nothing breaks. The page HTML is left
// out because Chrome does not reuse a prefetch for an iframe document.
export const TOOLS = "https://tools.wusoolcapital.com";

export const REPORT_SHELL = {
  styles: ["/report/00-styles.css?v=8"],
  scripts: [
    "/shared/submission-id.js?v=1",
    "/shared/analytics.js?v=6",
    "/shared/interactive.js?v=9",
    "/report/10-main.js?v=16",
    "/shared/height.js?v=3",
  ],
};
