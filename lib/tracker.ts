import type { JobCardData } from "@/app/components/job-types";

export const STATUS_OPTIONS = [
  { value: "saved", label: "Saved" },
  { value: "applied", label: "Applied" },
  { value: "interviewing", label: "Interviewing" },
  { value: "offer", label: "Offer" },
  { value: "closed", label: "Not moving forward" },
] as const;

export type SavedJobStatus = (typeof STATUS_OPTIONS)[number]["value"];
export type SavedJobWorkflow = {
  status: SavedJobStatus;
  note: string;
  followUp?: string;
  appliedOn?: string;
};

export type PersonalJob = {
  personal: true;
  id: string;
  title: string;
  company: string;
  location: string;
  applyUrl: string;
  legacyIds?: never;
};

export type TrackedJob = JobCardData | PersonalJob;

export function isPersonal(job: TrackedJob): job is PersonalJob {
  return "personal" in job && job.personal === true;
}

export function personalLink(raw: string) {
  if (!raw.trim()) return "";
  try {
    const url = new URL(raw);
    if (url.protocol === "https:" && !url.username && !url.password && url.href.length <= 2048) return url.href;
  } catch { /* Reject malformed URLs as well as relative links. */ }
  return null;
}

export function isPersonalRecord(job: Record<string, unknown>): job is PersonalJob {
  return job.personal === true && typeof job.id === "string" && /^local_[a-f0-9-]{36}$/.test(job.id)
    && typeof job.company === "string" && !!job.company.trim() && job.company.length <= 120
    && typeof job.title === "string" && !!job.title.trim() && job.title.length <= 180
    && typeof job.location === "string" && job.location.length <= 120
    && typeof job.applyUrl === "string" && personalLink(job.applyUrl) === job.applyUrl
    && job.legacyIds === undefined;
}

export function publicJobIds(jobs: readonly TrackedJob[]) {
  return jobs.filter(job => !isPersonal(job)).map(job => job.id).sort();
}

export function sameListing(a: TrackedJob, b: TrackedJob) {
  return a.id === b.id || !!a.legacyIds?.includes(b.id) || !!b.legacyIds?.includes(a.id);
}

export function changeStatus(workflow: SavedJobWorkflow, status: SavedJobStatus, today: string): SavedJobWorkflow {
  return {
    ...workflow, status,
    appliedOn: status === "saved" ? undefined :
      status === "applied" && workflow.status === "saved" ? today : workflow.appliedOn,
  };
}

export function matchesTracker(job: TrackedJob, workflow: SavedJobWorkflow, text: string) {
  const search = [job.company, job.title, job.location, workflow.note].join(" ").toLowerCase();
  return text.trim().toLowerCase().split(/\s+/).every(word => search.includes(word));
}

export type TrackerEntry = { job: TrackedJob; workflow: SavedJobWorkflow };

export function trackerDate(day?: string) {
  if (!day || !Number.isFinite(Date.parse(day))) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", dateStyle: "medium" }).format(new Date(day));
}

export function comparisonFacts({ job, workflow }: TrackerEntry, unavailable: string[]) {
  const listing = isPersonal(job) ? undefined : job;
  return {
    Status: STATUS_OPTIONS.find(item => item.value === workflow.status)?.label,
    Availability: unavailable.includes(job.id) ? "No longer in feed" : listing?.possiblyClosed ? "May be closed" : "",
    Location: job.location,
    Workplace: listing?.workplace,
    Level: listing?.roleLevel,
    Pay: listing?.compensation,
    "Apply by": trackerDate(listing?.deadline),
    "Visa support": listing && visaLabel(listing),
    "Applied on": trackerDate(workflow.appliedOn),
    "Follow-up": trackerDate(workflow.followUp),
  };
}

export function visaLabel(job: JobCardData) {
  return job.sponsorship ?? (job.listedRestriction
    ? job.listedRestriction + " (reported by source)" : undefined);
}

// Resolve against the filtered list each render, including a saved listing's
// previous ID after a refresh. Never show the same entry on both sides.
export function comparisonPair(entries: TrackerEntry[], ids: string[]): [TrackerEntry, TrackerEntry] | null {
  if (entries.length < 2) return null;
  const byId = (id: string) => entries.find(({ job }) => job.id === id || job.legacyIds?.includes(id));
  const right = byId(ids[1]);
  const first = byId(ids[0]) ?? entries.find(entry => entry !== right);
  if (!first) return null;
  const second = right && right.job.id !== first.job.id ? right : entries.find(entry => entry.job.id !== first.job.id);
  return second ? [first, second] : null;
}

function cell(value: string) {
  // Quoting alone doesn't keep spreadsheet apps from interpreting a formula.
  const escaped = value.replaceAll('"', '""');
  const prefix = /^\s*[-=+@＝＋＠－]/u.test(value) ? "'" : "";
  return '"' + prefix + escaped + '"';
}

export function trackerCsv(entries: { job: TrackedJob; workflow: SavedJobWorkflow }[], includeNotes = false) {
  const rows = [
    ["Company", "Role", "Location", "Status", "Applied on", "Follow up", "Job link", ...(includeNotes ? ["Private note"] : [])],
    ...entries.map(({ job, workflow }) => [
      job.company, job.title, job.location, STATUS_OPTIONS.find(item => item.value === workflow.status)!.label,
      workflow.appliedOn ?? "", workflow.followUp ?? "", job.applyUrl, ...(includeNotes ? [workflow.note] : []),
    ]),
  ];
  return "\uFEFF" + rows.map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
