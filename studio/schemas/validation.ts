import type { CustomValidator, FileValue } from "sanity";

// Limits match scripts/check-dist.mjs. Every template renders these fields
// as the page <title> and meta description without adding a suffix.
// check-dist trims the title before measuring it, but not the description.
interface Range {
  min: number;
  max: number;
  trim?: boolean;
}
export const SEO_TITLE: Range = { min: 30, max: 60 };
export const SEO_DESCRIPTION: Range = { min: 70, max: 160, trim: false };

// Whitespace alone counts as empty, as it does in scripts/check-content.mjs.
const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

export const required =
  (label: string): CustomValidator<string | undefined> =>
  (value) =>
    text(value) ? true : `${label} is required`;

// `applies` lets a shared field (the seo object) be strict for some document
// types only. Elsewhere it keeps just the upper limit.
export const inRange =
  (
    label: string,
    { min, max, trim = true }: Range,
    applies: (documentType?: string) => boolean = () => true,
  ): CustomValidator<string | undefined> =>
  (value, context) => {
    const length = trim ? text(value).length : String(value ?? "").length;
    const empty = !text(value);
    if (!applies(context.document?._type))
      return length > max
        ? `${label} is ${length} characters, the most is ${max}`
        : true;
    if (empty) return `${label} is required`;
    return length < min || length > max
      ? `${label} is ${length} characters, needs ${min} to ${max}`
      : true;
  };

// The tools app refuses a report file over this size, so the report never
// loads for readers. Matches _HTML_FILE_MAX_BYTES in wusool-infra
// (providers/sanity/report_source.py). Change both together.
export const HTML_FILE_MAX_BYTES = 20_000_000;

// Checks only when the tools app downloads the file: not for rich text
// reports, and not when the old `html` field holds the page.
export const htmlFileSize: CustomValidator<FileValue | undefined> = async (
  value,
  context,
) => {
  const ref = value?.asset?._ref;
  const doc = context.document;
  if (!ref || doc?.bodyFormat === "rich" || text(doc?.html)) return true;
  const size = await context
    .getClient({ apiVersion: "2026-02-27" })
    .fetch<number | null>("*[_id == $ref][0].size", { ref });
  if (!size || size <= HTML_FILE_MAX_BYTES) return true;
  // Rounded up, so a file just over the limit never reads as 20.0 MB.
  const mb = Math.ceil(size / 100_000) / 10;
  return `HTML bundle is ${mb} MB, the most is ${HTML_FILE_MAX_BYTES / 1_000_000} MB. Export it with smaller images.`;
};
