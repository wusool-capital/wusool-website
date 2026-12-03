// Referral partner modal: opens from [data-form="refer"], validates in the
// browser, posts to the tools API and shows a thank-you. A failed send shows
// an error and keeps the form, so the visitor can retry.
import { siteEvent } from "./site-track";
import { ApiError, FAIL_TEXT, analytics, post } from "./tools/lead";

const dialog = document.querySelector<HTMLDialogElement>("#refer-dialog");
const form = document.querySelector<HTMLFormElement>("#refer-form");
const thanks = document.querySelector<HTMLElement>("#refer-thanks");
const owner = document.querySelector<HTMLInputElement>("#refer-owner");
const ownerWrap = document.querySelector<HTMLElement>("#refer-owner-wrap");
const source = document.querySelector<HTMLInputElement>("#refer-source");
const error = document.querySelector<HTMLElement>("#refer-error");
const send = form?.querySelector<HTMLButtonElement>('button[type="submit"]');

// One id per opening, reused on a retry so the server stores the form once.
let submissionId = "";

if (dialog && form && thanks && owner && ownerWrap && source && error && send) {
  document.querySelectorAll<HTMLElement>('[data-form="refer"]').forEach((b) =>
    b.addEventListener("click", () => {
      // Start fresh each time, then record which button opened it.
      form.reset();
      ownerWrap.hidden = true;
      owner.required = false;
      source.value = b.dataset.source || "refer";
      submissionId = crypto.randomUUID();
      error.hidden = true;
      form.hidden = false;
      thanks.hidden = true;
      dialog.showModal();
    }),
  );
  dialog
    .querySelectorAll("[data-close]")
    .forEach((b) => b.addEventListener("click", () => dialog.close()));
  // Close on a click on the backdrop, but not when a text selection that
  // started in a field ends there.
  let downOnBackdrop = false;
  dialog.addEventListener("mousedown", (e) => {
    downOnBackdrop = e.target === dialog;
  });
  dialog.addEventListener("click", (e) => {
    if (downOnBackdrop && e.target === dialog) dialog.close();
  });
  // The owner's agreement is required only for an introduction.
  form.addEventListener("change", () => {
    const type = form.elements.namedItem("type") as RadioNodeList;
    const introduce = type.value === "introduce";
    ownerWrap.hidden = !introduce;
    owner.required = introduce;
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.reportValidity() || send.disabled) return;
    const data = new FormData(form);
    const text = (k: string) => String(data.get(k) ?? "").trim();
    const introduce = text("type") === "introduce";
    error.hidden = true;
    send.disabled = true;
    try {
      await post("/refer", {
        submission_id: submissionId,
        analytics: analytics(),
        source: source.value,
        type: text("type"),
        name: text("name"),
        firm: text("firm"),
        email: text("email"),
        phone: text("phone"),
        ...(text("notes") && { notes: text("notes") }),
        owner_consent: introduce && owner.checked,
        privacy: true,
      });
    } catch (err) {
      error.textContent =
        FAIL_TEXT[err instanceof ApiError ? err.kind : "server"];
      error.hidden = false;
      send.disabled = false;
      return;
    }
    send.disabled = false;
    form.hidden = true;
    siteEvent("form_submitted", { form: "refer" });
    thanks.hidden = false;
    thanks.querySelector<HTMLElement>("h2")?.focus();
  });
}
