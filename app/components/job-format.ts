import type { JobCardData } from "./job-types";

// Small display helpers shared by the results list, previews and job pages.
// Saved jobs keep the text from when they were saved, so every field but the
// place is optional here.

function amount(value: number, unit: "hour" | "year"): string {
  if (unit === "year") return `$${Number((value / 1000).toFixed(1))}k`;
  return `$${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

/** One style for every rate: `$27/hr`, `$20 to $30/hr` or `$84k to $110k/yr`. */
export function payLabel(job: Pick<JobCardData, "compensation" | "payScale">): string | undefined {
  if (job.payScale) {
    const { unit, min, max } = job.payScale;
    return `${amount(min, unit)}${max > min ? ` to ${amount(max, unit)}` : ""}/${unit === "hour" ? "hr" : "yr"}`;
  }
  const text = job.compensation?.replace(/\s*[–—]\s*/g, " to ").trim();
  // A long value is a benefits paragraph; the job page has room for it.
  return text && text.length <= 36 ? text : undefined;
}

/** `Austin, TX and 3 more` where a card has room for one line. */
export function placeLabel(location: string): string {
  const places = location.split("; ");
  // Some sources shorten the rest themselves: "Austin, TX +3".
  const hidden = Number(location.match(/ \+(\d{1,2})$/)?.[1] ?? 0);
  if (!hidden && places.length < 3) return places.join(" or ");
  return `${places[0].replace(/ \+\d{1,2}$/, "")} and ${hidden + places.length - 1} more`;
}

/** `Remote internship`, or just `Internship` when the source does not say. */
export function roleLabel(job: Pick<JobCardData, "roleLevel" | "workplace">): string {
  if (job.workplace === "Not confirmed") return job.roleLevel;
  return `${job.workplace} ${job.roleLevel.toLowerCase()}`;
}
