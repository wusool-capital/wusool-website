import type { CustomValidator } from "sanity";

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
