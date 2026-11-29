// Funnel events for the three native tools, ported from the tool-side script
// in wusool-infra (static/shared/analytics.js). embed.js loads PostHog, and
// only after Accept all, so events wait here until PostHog is ready and are
// dropped if the visitor does not accept. Only tool, step and language leave
// the page. No form value is read.
type Ph = {
  __loaded?: boolean;
  capture: (name: string, props: object, options?: object) => void;
  set_config?: (config: object) => void;
  startSessionRecording?: () => void;
  stopSessionRecording?: () => void;
};
type Queued = [name: string, props: Record<string, string>, options?: object];

const TOOLS: Record<string, string> = {
  "/benchmark": "benchmark",
  "/deal-readiness-tool": "readiness",
  "/valuation-tool": "valuation",
};
const tool = TOOLS[location.pathname.replace(/\/+$/, "")];
// Each native tool's own container: a click elsewhere on the page is not a start.
const TOOL_ROOT = "[data-readiness],#bm,[data-valuation]";
const QUEUE_MAX = 50;
const WAIT_MS = 15000;

const choice = () =>
  (document.cookie.match(/(?:^|; )wusool_analytics_consent=([^;]+)/) ?? [])[1];
const posthog = () => (window as unknown as { posthog?: Ph }).posthog;

let queue: Queued[] = [];
let timer: ReturnType<typeof setInterval> | undefined;
let recording = false;
let started = false;
let done = false;
let abandoned = false;
let lastStep: string | undefined;
const seen = new Set<string>();

// The id of the submission in progress, sent with every event as the old tools
// did, so a funnel can be joined to its lead. The first id a tool asks for is
// this page load's own, so events sent before the lead already carry it. A
// later one (edited answers, a new run) replaces it.
let submission: string = crypto.randomUUID();
let claimed = false;
export const newId = (): string => {
  if (claimed) submission = crypto.randomUUID();
  claimed = true;
  return submission;
};

// Analytics must never break a tool, so a failing PostHog call is swallowed.
function flush() {
  try {
    return send();
  } catch {
    queue = [];
    return true;
  }
}

function send() {
  const ph = posthog();
  if (!ph?.__loaded) return false;
  // Replay runs on tool pages only: embed.js starts PostHog with it off. Every
  // input is masked (PostHog's default), which covers the contact fields. The
  // project's replay switch in PostHog still decides whether anything records.
  if (!recording) {
    recording = true;
    ph.set_config?.({
      disable_session_recording: false,
      session_recording: { recordHeaders: false, recordBody: false },
      enable_recording_console_log: false,
      capture_performance: false,
    });
    ph.startSessionRecording?.();
  }
  for (const [name, props, options] of queue) ph.capture(name, props, options);
  queue = [];
  return true;
}

// Polls until embed.js has initialised PostHog, then sends what is waiting.
function wait() {
  if (timer) return;
  const until = Date.now() + WAIT_MS;
  timer = setInterval(() => {
    if (flush() || Date.now() > until) {
      clearInterval(timer);
      timer = undefined;
      if (Date.now() > until) queue = [];
    }
  }, 250);
}

function track(name: string, step?: string, options?: object) {
  const c = choice();
  if (!tool || (c && c !== "all")) return;
  const props: Record<string, string> = {
    tool,
    language: navigator.language.slice(0, 2).toLowerCase(),
    submission_id: submission,
  };
  if (step) props.step = step.slice(0, 100);
  if (queue.length < QUEUE_MAX) queue.push([name, props, options]);
  if (c === "all" && !flush()) wait();
}

// A step is counted once per page load: the back button re-runs transitions.
export function step(label: string) {
  if (seen.has(label)) return;
  seen.add(label);
  lastStep = label;
  track("tool_step_completed", label);
}

export function completed() {
  if (done) return;
  done = true;
  track("tool_completed", lastStep);
}

if (tool) {
  // A first-time visitor decides after the page opens: send on all, drop otherwise.
  window.addEventListener("wusool-consent", (e) => {
    if ((e as CustomEvent).detail?.choice === "all") {
      if (!flush()) wait();
    } else {
      queue = [];
      clearInterval(timer);
      timer = undefined;
      recording = false;
      posthog()?.stopSessionRecording?.();
    }
  });
  for (const type of ["input", "change", "click"])
    document.addEventListener(
      type,
      (e) => {
        const el = (e.target as Element).closest?.(
          "input,select,textarea,button,label",
        );
        if (started || !el?.closest(TOOL_ROOT)) return;
        started = true;
        track("tool_started");
      },
      true,
    );
  // sendBeacon survives the page closing, where an ordinary request would not.
  window.addEventListener("pagehide", () => {
    if (!started || done || abandoned) return;
    abandoned = true;
    track("tool_abandoned", lastStep, { transport: "sendBeacon" });
  });
  track("tool_opened");
}
