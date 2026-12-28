/**
 * Timley's demo jobs domain.
 *
 * The original nine-source ingestion catalog was not present in the supplied
 * starter. The catalog and records in this file are representative demo data,
 * deliberately labelled as such so they are not mistaken for production crawl
 * history. The public query surface mirrors a server-side repository and can be
 * replaced by a database-backed implementation without changing UI callers.
 */

export type SourceId =
  | "greenhouse"
  | "lever"
  | "ashby"
  | "workday"
  | "smartrecruiters"
  | "icims"
  | "jobvite"
  | "simplify"
  | "github-new-grad";

export type SourceKind = "official-ats" | "community-feed";

export type SourceCatalogEntry = {
  id: SourceId;
  name: string;
  type: SourceKind;
  typeLabel: "Official employer ATS" | "Community feed";
  description: string;
  authorityRank: number;
  expectedCadenceHours: number;
  isDemo: true;
};

export const DEMO_SOURCE_CATALOG_NOTICE =
  "Representative demo sources. Replace these entries with Timley’s verified production source catalog before launch.";

/** Shared by mock ingestion, source preference, health reporting, and the UI. */
export const SOURCE_CATALOG: readonly SourceCatalogEntry[] = Object.freeze([
  {
    id: "greenhouse",
    name: "Greenhouse",
    type: "official-ats",
    typeLabel: "Official employer ATS",
    description: "Representative public employer boards powered by Greenhouse.",
    authorityRank: 0,
    expectedCadenceHours: 24,
    isDemo: true,
  },
  {
    id: "lever",
    name: "Lever",
    type: "official-ats",
    typeLabel: "Official employer ATS",
    description: "Representative public employer boards powered by Lever.",
    authorityRank: 0,
    expectedCadenceHours: 24,
    isDemo: true,
  },
  {
    id: "ashby",
    name: "Ashby",
    type: "official-ats",
    typeLabel: "Official employer ATS",
    description: "Representative public employer boards powered by Ashby.",
    authorityRank: 0,
    expectedCadenceHours: 24,
    isDemo: true,
  },
  {
    id: "workday",
    name: "Workday",
    type: "official-ats",
    typeLabel: "Official employer ATS",
    description: "Representative public employer career sites powered by Workday.",
    authorityRank: 0,
    expectedCadenceHours: 24,
    isDemo: true,
  },
  {
    id: "smartrecruiters",
    name: "SmartRecruiters",
    type: "official-ats",
    typeLabel: "Official employer ATS",
    description: "Representative public employer boards powered by SmartRecruiters.",
    authorityRank: 0,
    expectedCadenceHours: 24,
    isDemo: true,
  },
  {
    id: "icims",
    name: "iCIMS",
    type: "official-ats",
    typeLabel: "Official employer ATS",
    description: "Representative public employer career sites powered by iCIMS.",
    authorityRank: 0,
    expectedCadenceHours: 24,
    isDemo: true,
  },
  {
    id: "jobvite",
    name: "Jobvite",
    type: "official-ats",
    typeLabel: "Official employer ATS",
    description: "Representative public employer boards powered by Jobvite.",
    authorityRank: 0,
    expectedCadenceHours: 24,
    isDemo: true,
  },
  {
    id: "simplify",
    name: "Simplify community feed",
    type: "community-feed",
    typeLabel: "Community feed",
    description: "Representative community-discovered links that resolve to employer applications.",
    authorityRank: 1,
    expectedCadenceHours: 24,
    isDemo: true,
  },
  {
    id: "github-new-grad",
    name: "GitHub new-grad community list",
    type: "community-feed",
    typeLabel: "Community feed",
    description: "Representative community-maintained internship and new-grad links.",
    authorityRank: 1,
    expectedCadenceHours: 24,
    isDemo: true,
  },
]);

const SOURCE_BY_ID = new Map<SourceId, SourceCatalogEntry>(
  SOURCE_CATALOG.map((source) => [source.id, source]),
);
const SOURCE_ORDER = new Map<SourceId, number>(
  SOURCE_CATALOG.map((source, index) => [source.id, index]),
);

export type JobLevelFilter = "all" | "internship" | "new-grad";

export type JobMajorFilter =
  | "all"
  | "computer-science"
  | "engineering"
  | "business";

export type JobMajorOption = {
  id: JobMajorFilter;
  label: string;
  niches: Array<{ id: string; label: string }>;
};

/** The familiar Timley major groups, adapted to the current job taxonomy. */
export const JOB_MAJOR_OPTIONS: readonly JobMajorOption[] = Object.freeze([
  {
    id: "all",
    label: "All majors",
    niches: [{ id: "all", label: "All roles" }],
  },
  {
    id: "computer-science",
    label: "Computer Science",
    niches: [
      { id: "all", label: "All CS roles" },
      { id: "software-engineering", label: "Software Engineering" },
      { id: "cloud-infra", label: "Cloud / Infra" },
      { id: "site-reliability", label: "Site Reliability" },
      { id: "security", label: "Security" },
      { id: "data-ml", label: "Data / ML" },
      { id: "quant", label: "Quant" },
    ],
  },
  {
    id: "engineering",
    label: "Engineering",
    niches: [
      { id: "all", label: "All engineering" },
      { id: "hardware-firmware", label: "Hardware / Firmware" },
      { id: "electrical", label: "Electrical" },
      { id: "mechanical", label: "Mechanical" },
      { id: "civil", label: "Civil" },
      { id: "aerospace", label: "Aerospace" },
      { id: "manufacturing", label: "Manufacturing" },
      { id: "industrial", label: "Industrial" },
      { id: "materials", label: "Materials" },
    ],
  },
  {
    id: "business",
    label: "Business",
    niches: [
      { id: "all", label: "All business" },
      { id: "finance", label: "Finance" },
      { id: "consulting", label: "Consulting" },
      { id: "accounting", label: "Accounting" },
      { id: "operations", label: "Operations" },
      { id: "product", label: "Product" },
      { id: "marketing", label: "Marketing" },
      { id: "supply-chain", label: "Supply Chain" },
    ],
  },
]);

const JOB_MAJOR_BY_ID = new Map(
  JOB_MAJOR_OPTIONS.map((major) => [major.id, major]),
);

/** Structurally matches app/components/job-types.ts. */
export type JobFilters = {
  q: string;
  /** Exact employer filter used by shareable company links. */
  company: string;
  level: JobLevelFilter;
  major: JobMajorFilter;
  niche: string;
  location: string;
  remote: boolean;
  sponsorship: boolean;
  /** Leave out roles a source lists as no sponsorship or US citizens only. */
  unrestricted: boolean;
  /** Only listings Timley first found in the last 24 hours. */
  fresh: boolean;
  pay: string;
  sort: "" | "pay";
  term: string;
  source: string;
};

export const DEFAULT_FILTERS: Readonly<JobFilters> = Object.freeze({
  q: "",
  company: "",
  level: "all",
  major: "all",
  niche: "all",
  location: "",
  remote: false,
  sponsorship: false,
  unrestricted: false,
  fresh: false,
  pay: "",
  sort: "",
  term: "",
  source: "",
});

/** A sponsorship limit reported by a community list, not checked with the employer. */
export type ListedRestriction = "No sponsorship" | "US citizens only";

/** Maps a stored community sponsorship code to a listed restriction. */
export function listedRestrictionFrom(value: unknown): ListedRestriction | undefined {
  if (typeof value !== "string") return undefined;
  if (value === "us-citizenship" || value === "citizens-only") return "US citizens only";
  if (value === "no-sponsorship") return "No sponsorship";
  return undefined;
}

/** Merged duplicates keep the strictest limit any source lists. */
export function strongestListedRestriction(
  values: readonly (ListedRestriction | undefined)[],
): ListedRestriction | undefined {
  if (values.includes("US citizens only")) return "US citizens only";
  if (values.includes("No sponsorship")) return "No sponsorship";
  return undefined;
}

export type RawJobRecord = {
  sourceRecordId: string;
  sourceId: SourceId;
  companyName: string;
  canonicalEmployerId?: string;
  title: string;
  location: string;
  roleLevel: "Internship" | "New grad";
  workplace: "Remote" | "Hybrid" | "On-site" | "Not confirmed";
  category: string;
  team?: string;
  summary?: string;
  compensation?: string;
  sponsorship?: "Confirmed" | "Not offered";
  listedRestriction?: ListedRestriction;
  logoText: string;
  logoTone: string;
  applicationUrl: string;
  sourceUrl?: string;
  atsHostname?: string | null;
  requisitionId?: string | null;
  employerPostedAt?: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  active: boolean;
};

export type CanonicalJob = {
  id: string;
  /** Compatibility alias for a prior public ID; never used when ambiguous. */
  legacyId?: string;
  /** Exact prior URL-derived IDs retained when provider canonicalization wins. */
  legacyIds?: readonly string[];
  dedupeKey: string | null;
  normalizedAtsHostname: string | null;
  normalizedEmployer: string;
  normalizedRequisitionId: string | null;
  primarySourceId: SourceId;
  contributingSourceIds: SourceId[];
  sourceRecordIds: string[];
  companyName: string;
  title: string;
  titleQuality?: "complete" | "truncated";
  eligibilityStatus?: "accepted" | "review" | "quarantined";
  location: string;
  roleLevel: "Internship" | "New grad";
  workplace: "Remote" | "Hybrid" | "On-site" | "Not confirmed";
  category: string;
  /** Exact taxonomy supplied by the production jobs repository, when present. */
  majorIds?: readonly string[];
  nicheIds?: readonly string[];
  team?: string;
  summary?: string;
  compensation?: string;
  sponsorship?: "Confirmed" | "Not offered";
  listedRestriction?: ListedRestriction;
  logoText: string;
  logoTone: string;
  companyDomain?: string;
  applicationUrl: string;
  employerPostedAt: string | null;
  dateProvenance?: "employer-verified" | "source-reported";
  /** Date-only employer values must not be presented with invented hour precision. */
  employerPostedPrecision?: "date" | "timestamp";
  firstSeenAt: string;
  lastSeenAt: string;
  lastCheckedAt?: string;
  sourceLabels?: readonly string[];
  evidenceUrl?: string;
  evidenceCheckedAt?: string;
  deadline?: string;
  degrees?: readonly string[];
  requirements?: readonly string[];
  active: boolean;
};

/** Structurally matches the UI's JobCardData type. */
export type JobListItem = {
  payScale?: PayScale;
  id: string;
  eligibilityNeedsReview?: boolean;
  evidenceUrl?: string;
  evidenceCheckedAt?: string;
  deadline?: string;
  degrees?: readonly string[];
  requirements?: readonly string[];
  legacyIds?: readonly string[];

  company: string;
  title: string;
  location: string;
  freshnessLabel: string;
  freshnessKind: "posted" | "reported" | "found";
  roleLevel: "Internship" | "New grad";
  workplace: "Remote" | "Hybrid" | "On-site" | "Not confirmed";
  compensation?: string;
  sponsorship?: "Confirmed" | "Not offered";
  listedRestriction?: ListedRestriction;
  logoText: string;
  logoTone: string;
  companyDomain?: string;
  applyUrl: string;
  sourceNames: string[];
  team?: string;
  summary?: string;
  titleIncomplete?: boolean;
  dateProvenance?: "employer-verified" | "source-reported";
  possibleRepost?: boolean;
  postedAt?: string | null;
  postedAtPrecision?: "date" | "timestamp";
  firstSeenAt?: string;
  lastSeenAt?: string;
  lastCheckedAt?: string;
  /** Timley first found this listing within 24 hours of the page's evaluation time. */
  isNew?: boolean;
  /**
   * "3 hours ago" when Timley first saw the role, shown beside a posting date.
   * Only set when the card leads with a posting date and the role was found
   * less than FOUND_TIME_DAYS ago; undated roles already show their found time.
   */
  foundLabel?: string;
  /** The source posting date is at least STALE_LISTING_DAYS old, so the role may be closed. */
  possiblyClosed?: boolean;
};

export type PopularCompany = {
  name: string;
  domain?: string;
  recentPostings: number;
};

export type Freshness = {
  kind: "posted" | "reported" | "found";
  at: string;
  label: string;
  precision: "date" | "timestamp";
  semanticLabel: "Verified employer posting date" | "Source-reported date" | "First observed by Timley";
};

export type SourceHealth = {
  id: SourceId;
  name: string;
  type: SourceKind;
  typeLabel: SourceCatalogEntry["typeLabel"];
  lastSuccessfulUpdateAt: string;
  healthy: boolean;
  isDemo: true;
};

export type FeedStats = {
  activeJobs: number;
  addedToday: number;
  addedThisWeek: number;
  newThisWeek: number;
  currentSources: number;
  healthySources: number;
  totalSources: number;
  lastCompleteUpdateAt: string;
  sourceHealth: SourceHealth[];
  catalogNotice: string;
};

export type JobPage = {
  items: JobListItem[];
  nextCursor: string | null;
  total: number;
  asOf: string;
  evaluatedAt: string;
  filters: JobFilters;
};

export const DEMO_CANONICAL_JOB_COUNT = 4_416;
export const DEFAULT_PAGE_SIZE = 36;
export const MAX_PAGE_SIZE = 60;
const CURSOR_VERSION = 5;
const HOUR_MS = 60 * 60 * 1_000;
const DAY_MS = 24 * HOUR_MS;
const FUTURE_DATE_TOLERANCE_MS = 6 * HOUR_MS;

function sourceFor(id: SourceId): SourceCatalogEntry {
  const source = SOURCE_BY_ID.get(id);
  if (!source) throw new Error(`Unknown source: ${id}`);
  return source;
}

function isSourceId(value: string): value is SourceId {
  return SOURCE_BY_ID.has(value as SourceId);
}

function asDate(value: string | Date, fieldName: string): Date {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new TypeError(`${fieldName} must be a valid date`);
  }
  return date;
}

function canonicalTimestamp(value: string | Date, fieldName: string): string {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return `${value}T00:00:00.000Z`;
  }
  if (
    typeof value === "string" &&
    !/[zZ]$|[+-]\d{2}:?\d{2}$/.test(value)
  ) {
    throw new TypeError(`${fieldName} must include a timezone`);
  }
  return asDate(value, fieldName).toISOString();
}

function optionalCanonicalTimestamp(
  value: string | null | undefined,
  fieldName: string,
): string | null {
  if (!value) return null;
  try {
    return canonicalTimestamp(value, fieldName);
  } catch {
    return null;
  }
}

/**
 * Normalizes known ATS aliases while retaining a Workday/iCIMS tenant when it
 * is present. Unknown valid hosts remain host-specific; they are not guessed.
 */
export function normalizeAtsHostname(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    return canonicalAtsHostname(new URL(value.includes("://") ? value : `https://${value}`).hostname);
  } catch {
    return null;
  }
}

/** `normalizeAtsHostname` for a hostname that a URL parser already produced. */
export function canonicalAtsHostname(parsedHostname: string): string | null {
  const hostname = parsedHostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");

  if (/^(?:boards|job-boards|job-boards\.eu)\.greenhouse\.io$/.test(hostname)) {
    return "greenhouse.io";
  }
  if (/^(?:jobs|api)\.lever\.co$/.test(hostname)) return "lever.co";
  if (/^(?:jobs|api)\.ashbyhq\.com$/.test(hostname)) return "ashbyhq.com";
  if (/^(?:jobs|careers)\.smartrecruiters\.com$/.test(hostname)) {
    return "smartrecruiters.com";
  }
  if (/^(?:jobs|hire)\.jobvite\.com$/.test(hostname)) return "jobvite.com";

  const workday = hostname.match(/^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/);
  if (workday) return `${workday[1]}.myworkdayjobs.com`;

  const icims = hostname.match(/^(?:careers?|jobs)-([a-z0-9-]+)\.icims\.com$/);
  if (icims) return `${icims[1]}.icims.com`;

  return hostname || null;
}

// The same few thousand names are normalized for every listing and page.
const EMPLOYER_NAMES = new Map<string, string | null>();

/** Conservative normalization; explicit canonical employer IDs are preferred. */
export function normalizeEmployer(value: string | null | undefined): string | null {
  if (!value) return null;
  const known = EMPLOYER_NAMES.get(value);
  if (known !== undefined) return known;
  if (EMPLOYER_NAMES.size >= 10_000) EMPLOYER_NAMES.clear();
  const normalized = normalizeEmployerName(value);
  EMPLOYER_NAMES.set(value, normalized);
  return normalized;
}

function normalizeEmployerName(value: string): string | null {
  const normalized = value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s+(?:incorporated|inc|limited|ltd|llc|corporation|corp|company|co|plc)$/i, "")
    .trim();
  return normalized || null;
}

/** Requisition punctuation is preserved to avoid broad, uncertain merging. */
export function normalizeRequisitionId(value: string | null | undefined): string | null {
  if (!value) return null;
  const normalized = value
    .normalize("NFKC")
    .trim()
    .replace(/^#+\s*/, "")
    .replace(/\s+/g, "")
    .toLocaleUpperCase("en-US");
  return normalized || null;
}

export function isTruncatedJobTitle(value: string): boolean {
  // NFKC spells the ellipsis character as three periods.
  return value.normalize("NFKC").trimEnd().endsWith("...");
}

function hasExplicitEarlyCareerEvidence(title: string): boolean {
  return /\b(?:intern(?:ship)?|co(?:-|\s)?op|new\s*(?:-|\/|\s)\s*grad(?:uate)?|recent\s*(?:-|\/|\s)\s*grad(?:uate)?|university\s+graduate|early\s+career|entry\s*(?:-|\s)\s*level|graduate|student|trainee|apprentice|junior)\b/i.test(title);
}

/** Title signals request review; only employer evidence can exclude a discovered role. */
export function classifyEarlyCareerEligibility(
  title: string,
  roleLevel: CanonicalJob["roleLevel"],
): "accepted" | "review" | "quarantined" {
  const normalized = title.normalize("NFKC").trim();
  if (roleLevel === "Internship" || hasExplicitEarlyCareerEvidence(normalized)) return "accepted";
  if (/\b(?:senior|sr|principal|staff|lead|architect|director|manager|head|vice president|vp|postdoc|postdoctoral)\b/i.test(normalized) ||
      /\b(?:engineer|developer|scientist|analyst|level|grade)\s+(?:ii|iii|iv|[2-9])\b/i.test(normalized)) return "review";
  return "accepted";
}

function isPubliclyEligible(job: CanonicalJob): boolean {
  return job.eligibilityStatus !== "quarantined";
}

export type AtsIdentityInput = Pick<
  RawJobRecord,
  "atsHostname" | "applicationUrl" | "canonicalEmployerId" | "companyName" | "requisitionId"
>;

/** Returns null unless every high-confidence component is present. */
export function buildAtsDedupeKey(record: AtsIdentityInput): string | null {
  const hostname = normalizeAtsHostname(record.atsHostname ?? record.applicationUrl);
  const employer = normalizeEmployer(record.canonicalEmployerId ?? record.companyName);
  const requisition = normalizeRequisitionId(record.requisitionId);
  if (!hostname || !employer || !requisition) return null;
  return [hostname, employer, requisition].join("\u001f");
}

/** Genuine employer dates are nullable and are never replaced with discovery time. */
export function sanitizeEmployerPostedAt(
  value: string | null | undefined,
  now: string | Date,
): string | null {
  const canonical = optionalCanonicalTimestamp(value, "employerPostedAt");
  if (!canonical) return null;
  const futureBoundary = asDate(now, "now").getTime() + FUTURE_DATE_TOLERANCE_MS;
  return Date.parse(canonical) <= futureBoundary ? canonical : null;
}

type PreparedRecord = RawJobRecord & {
  dedupeKey: string | null;
  normalizedAtsHostname: string | null;
  normalizedEmployer: string;
  normalizedRequisitionId: string | null;
  employerPostedAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
};

function prepareRecord(record: RawJobRecord, now: string | Date): PreparedRecord {
  const source = sourceFor(record.sourceId);
  const normalizedEmployer = normalizeEmployer(
    record.canonicalEmployerId ?? record.companyName,
  );
  if (!normalizedEmployer) {
    throw new TypeError(`Record ${record.sourceRecordId} has no usable employer`);
  }
  const firstSeenAt = canonicalTimestamp(record.firstSeenAt, "firstSeenAt");
  const lastSeenAt = canonicalTimestamp(record.lastSeenAt, "lastSeenAt");
  if (Date.parse(lastSeenAt) < Date.parse(firstSeenAt)) {
    throw new TypeError(`Record ${record.sourceRecordId} was last seen before it was first seen`);
  }

  return {
    ...record,
    normalizedAtsHostname: normalizeAtsHostname(
      record.atsHostname ?? record.applicationUrl,
    ),
    normalizedEmployer,
    normalizedRequisitionId: normalizeRequisitionId(record.requisitionId),
    dedupeKey: buildAtsDedupeKey(record),
    // Community timestamps are discovery evidence, not genuine employer dates.
    employerPostedAt:
      source.type === "official-ats"
        ? sanitizeEmployerPostedAt(record.employerPostedAt, now)
        : null,
    firstSeenAt,
    lastSeenAt,
  };
}

function lexicalCompare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function comparePrimaryRecords(a: PreparedRecord, b: PreparedRecord): number {
  const aSource = sourceFor(a.sourceId);
  const bSource = sourceFor(b.sourceId);
  return (
    aSource.authorityRank - bSource.authorityRank ||
    Number(!a.employerPostedAt) - Number(!b.employerPostedAt) ||
    (SOURCE_ORDER.get(a.sourceId) ?? 999) - (SOURCE_ORDER.get(b.sourceId) ?? 999) ||
    lexicalCompare(a.sourceRecordId, b.sourceRecordId)
  );
}

function fnv1a64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let high = 0x811c9dc5;
  let low = 0x9e3779b1;
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index];
    high = Math.imul(high ^ byte, 0x01000193) >>> 0;
    low = Math.imul(low ^ (byte + index), 0x01000193) >>> 0;
  }
  return high.toString(16).padStart(8, "0") + low.toString(16).padStart(8, "0");
}

function canonicalJobId(group: PreparedRecord[]): string {
  const key = group[0].dedupeKey;
  const identity = key ?? `${group[0].sourceId}\u001f${group[0].sourceRecordId}`;
  return `job_${fnv1a64(identity)}`;
}

/**
 * Merges only exact ATS/employer/requisition matches. Similar titles, locations,
 * or employers without the full key remain distinct by design.
 */
export function deduplicateJobs(
  records: readonly RawJobRecord[],
  options: { now?: string | Date } = {},
): CanonicalJob[] {
  const now = options.now ?? new Date();
  const groups = new Map<string, PreparedRecord[]>();

  for (const rawRecord of records) {
    const record = prepareRecord(rawRecord, now);
    const groupKey =
      record.dedupeKey ?? `source-record\u001f${record.sourceId}\u001f${record.sourceRecordId}`;
    const group = groups.get(groupKey);
    if (group) group.push(record);
    else groups.set(groupKey, [record]);
  }

  return [...groups.values()].map((unsortedGroup) => {
    const group = [...unsortedGroup].sort(comparePrimaryRecords);
    const primary = group[0];
    const officialRecords = group.filter(
      (record) => sourceFor(record.sourceId).type === "official-ats",
    );
    const datedOfficial = officialRecords.find((record) => record.employerPostedAt);
    const contributingSourceIds = [...new Set(group.map((record) => record.sourceId))].sort(
      (a, b) => (SOURCE_ORDER.get(a) ?? 999) - (SOURCE_ORDER.get(b) ?? 999),
    );
    const activeEvidence = officialRecords.length > 0 ? officialRecords : group;
    const titleRecord = [...group].sort((left, right) =>
      Number(isTruncatedJobTitle(left.title)) - Number(isTruncatedJobTitle(right.title)) ||
      comparePrimaryRecords(left, right) ||
      right.title.length - left.title.length
    )[0];
    const titleQuality = isTruncatedJobTitle(titleRecord.title) ? "truncated" : "complete";

    return {
      id: canonicalJobId(group),
      dedupeKey: primary.dedupeKey,
      normalizedAtsHostname: primary.normalizedAtsHostname,
      normalizedEmployer: primary.normalizedEmployer,
      normalizedRequisitionId: primary.normalizedRequisitionId,
      primarySourceId: primary.sourceId,
      contributingSourceIds,
      sourceRecordIds: group.map((record) => record.sourceRecordId).sort(lexicalCompare),
      companyName: primary.companyName,
      title: titleRecord.title,
      titleQuality,
      eligibilityStatus: classifyEarlyCareerEligibility(titleRecord.title, primary.roleLevel),
      location: primary.location,
      roleLevel: primary.roleLevel,
      workplace: primary.workplace,
      category: primary.category,
      team: primary.team,
      summary: primary.summary,
      compensation: primary.compensation,
      sponsorship: primary.sponsorship,
      listedRestriction: primary.sponsorship === "Confirmed"
        ? undefined
        : strongestListedRestriction(group.map((record) => record.listedRestriction)),
      logoText: primary.logoText,
      logoTone: primary.logoTone,
      applicationUrl: primary.applicationUrl,
      employerPostedAt: datedOfficial?.employerPostedAt ?? null,
      dateProvenance: datedOfficial ? "employer-verified" : undefined,
      employerPostedPrecision: datedOfficial ? "timestamp" : undefined,
      firstSeenAt: group
        .map((record) => record.firstSeenAt)
        .sort(lexicalCompare)[0],
      lastSeenAt: group
        .map((record) => record.lastSeenAt)
        .sort(lexicalCompare)
        .at(-1)!,
      lastCheckedAt: group
        .map((record) => record.lastSeenAt)
        .sort(lexicalCompare)
        .at(-1)!,
      sourceLabels: contributingSourceIds.map((sourceId) => sourceFor(sourceId).name),
      active: activeEvidence.some((record) => record.active),
    };
  });
}

function utcDayStart(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function relativeDateLabel(
  timestamp: string,
  now: string | Date,
): string {
  const nowDate = asDate(now, "now");
  const then = asDate(timestamp, "timestamp");
  const elapsedMs = Math.max(0, nowDate.getTime() - then.getTime());
  const minutes = Math.floor(elapsedMs / 60_000);
  const hours = Math.floor(elapsedMs / HOUR_MS);
  const days = Math.floor(elapsedMs / DAY_MS);

  const plural = (value: number, unit: string) =>
    `${value} ${unit}${value === 1 ? "" : "s"} ago`;

  if (minutes < 1) return "Just now";
  if (minutes < 60) return plural(minutes, "minute");
  if (hours < 24) return plural(hours, "hour");
  if (days < 30) return plural(days, "day");
  if (days < 365) return plural(Math.floor(days / 30), "month");
  return plural(Math.floor(days / 365), "year");
}

function relativeCalendarDateLabel(timestamp: string, now: string | Date): string {
  const nowDate = asDate(now, "now");
  const then = asDate(timestamp, "timestamp");
  const calendarDays = Math.max(
    0,
    Math.floor((utcDayStart(nowDate) - utcDayStart(then)) / DAY_MS),
  );
  if (calendarDays === 0) return "today";
  if (calendarDays === 1) return "yesterday";
  if (calendarDays < 30) return `${calendarDays} days ago`;
  if (calendarDays < 365) {
    const months = Math.floor(calendarDays / 30);
    return `${months} month${months === 1 ? "" : "s"} ago`;
  }
  const years = Math.floor(calendarDays / 365);
  return `${years} year${years === 1 ? "" : "s"} ago`;
}

export function getFreshness(job: CanonicalJob, now: string | Date): Freshness {
  if (job.employerPostedAt) {
    const precision = job.employerPostedPrecision ?? "timestamp";
    const verified = job.dateProvenance === "employer-verified";
    return {
      kind: verified ? "posted" : "reported",
      at: job.employerPostedAt,
      label: precision === "date"
        ? relativeCalendarDateLabel(job.employerPostedAt, now)
        : relativeDateLabel(job.employerPostedAt, now),
      precision,
      semanticLabel: verified ? "Verified employer posting date" : "Source-reported date",
    };
  }
  return {
    kind: "found",
    at: job.firstSeenAt,
    label: relativeDateLabel(job.firstSeenAt, now),
    precision: "timestamp",
    semanticLabel: "First observed by Timley",
  };
}

export function isNewThisWeek(job: CanonicalJob, now: string | Date): boolean {
  if (!job.employerPostedAt || job.dateProvenance !== "employer-verified") return false;
  const elapsed = asDate(now, "now").getTime() - Date.parse(job.employerPostedAt);
  return elapsed >= 0 && elapsed <= 7 * DAY_MS;
}

export type JobSortTuple = {
  sortAt: string;
  freshnessKind: "posted" | "reported" | "found";
  id: string;
};

/** Compare two timestamps. The canonical UTC form already sorts as text. */
function isEarlier(a: string, b: string): boolean {
  const canonical = a.length === 24 && b.length === 24 && a.endsWith("Z") && b.endsWith("Z");
  return canonical ? a < b : Date.parse(a) < Date.parse(b);
}

export function getJobSortTuple(job: CanonicalJob): JobSortTuple {
  const usesVerifiedDate = Boolean(
    job.employerPostedAt && job.dateProvenance === "employer-verified",
  );
  return {
    sortAt: usesVerifiedDate ? job.employerPostedAt! :
      job.employerPostedAt && isEarlier(job.employerPostedAt, job.firstSeenAt)
        ? job.employerPostedAt : job.firstSeenAt,
    freshnessKind: usesVerifiedDate
      ? "posted"
      : job.employerPostedAt
        ? "reported"
        : "found",
    id: job.id,
  };
}

function compareSortTuples(a: JobSortTuple, b: JobSortTuple): number {
  if (a.sortAt !== b.sortAt) return a.sortAt > b.sortAt ? -1 : 1;
  if (a.freshnessKind !== b.freshnessKind) {
    const order = { posted: 0, found: 1, reported: 2 } as const;
    return order[a.freshnessKind] - order[b.freshnessKind];
  }
  return lexicalCompare(a.id, b.id);
}

export function compareJobsNewestFirst(a: CanonicalJob, b: CanonicalJob): number {
  return compareSortTuples(getJobSortTuple(a), getJobSortTuple(b));
}

/**
 * Sort by a key computed once per job. Sort keys parse dates, so computing
 * them inside the comparator repeats that work for every comparison.
 */
function sortJobsBy<Key>(
  jobs: readonly CanonicalJob[],
  keyFor: (job: CanonicalJob) => Key,
  compare: (a: Key, b: Key) => number,
): CanonicalJob[] {
  return jobs
    .map((job) => ({ job, key: keyFor(job) }))
    .sort((a, b) => compare(a.key, b.key))
    .map(({ job }) => job);
}

export function sortJobsNewestFirst(jobs: readonly CanonicalJob[]): CanonicalJob[] {
  return sortJobsBy(jobs, getJobSortTuple, compareSortTuples);
}

export type FeedSortTuple = JobSortTuple & {
  ageBucketMs: number;
  companyKey: string;
};

function relativeAgeBucketMs(timestamp: string, now: string | Date): number {
  const elapsedMs = Math.max(0, asDate(now, "now").getTime() - Date.parse(timestamp));
  const minutes = Math.floor(elapsedMs / 60_000);
  const hours = Math.floor(elapsedMs / HOUR_MS);
  const days = Math.floor(elapsedMs / DAY_MS);
  if (minutes < 1) return 0;
  if (minutes < 60) return minutes * 60_000;
  if (hours < 24) return hours * HOUR_MS;
  if (days < 30) return days * DAY_MS;
  if (days < 365) return Math.floor(days / 30) * 30 * DAY_MS;
  return Math.floor(days / 365) * 365 * DAY_MS;
}

export function getFeedSortTuple(
  job: CanonicalJob,
  now: string | Date,
): FeedSortTuple {
  const base = getJobSortTuple(job);
  return {
    ...base,
    ageBucketMs: relativeAgeBucketMs(base.sortAt, now),
    companyKey: job.normalizedEmployer || normalizeEmployer(job.companyName) || "",
  };
}

function compareFeedSortTuples(a: FeedSortTuple, b: FeedSortTuple): number {
  if (a.ageBucketMs !== b.ageBucketMs) return a.ageBucketMs - b.ageBucketMs;
  const companyOrder = lexicalCompare(a.companyKey, b.companyKey);
  if (companyOrder !== 0) return companyOrder;
  return compareSortTuples(a, b);
}

export function sortJobsForFeed(
  jobs: readonly CanonicalJob[],
  now: string | Date,
): CanonicalJob[] {
  const reference = asDate(now, "now");
  return sortJobsBy(jobs, (job) => getFeedSortTuple(job, reference), compareFeedSortTuples);
}

type SearchParamRecord = Record<string, string | string[] | undefined>;
type FilterInput = URLSearchParams | SearchParamRecord | Partial<JobFilters> | null | undefined;

function inputValue(input: FilterInput, key: string): string {
  if (!input) return "";
  if (input instanceof URLSearchParams) return input.get(key) ?? "";
  const value = input[key as keyof typeof input];
  if (Array.isArray(value)) return String(value[0] ?? "");
  if (typeof value === "boolean") return value ? "true" : "";
  return typeof value === "string" ? value : "";
}

function cleanText(value: string, maxLength: number): string {
  return value.normalize("NFKC").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

function inputBoolean(value: string): boolean {
  return /^(?:1|true|on|yes)$/i.test(value);
}

/** Parses and validates all shareable feed filters. Unknown values fail closed. */
export function parseFilters(input: FilterInput = undefined): JobFilters {
  const q = cleanText(inputValue(input, "q"), 120);
  const company = cleanText(inputValue(input, "company"), 120);
  const location = cleanText(inputValue(input, "location"), 80);
  const levelValue = inputValue(input, "level");
  const level: JobLevelFilter =
    levelValue === "internship" || levelValue === "new-grad" ? levelValue : "all";
  const majorValue = inputValue(input, "major");
  const major: JobMajorFilter =
    majorValue === "computer-science" || majorValue === "engineering" || majorValue === "business"
      ? majorValue
      : "all";
  const requestedNiche = cleanText(inputValue(input, "niche"), 40);
  const majorDefinition = JOB_MAJOR_BY_ID.get(major) ?? JOB_MAJOR_OPTIONS[0];
  const niche = majorDefinition.niches.some((option) => option.id === requestedNiche)
    ? requestedNiche
    : "all";
  const requestedPay = inputValue(input, "pay");
  const pay = /^(?:listed|hour(?:-[1-9]\d{0,2})?|year(?:-[1-9]\d{3,6})?)$/.test(requestedPay) ? requestedPay : "";
  const sourceValue = inputValue(input, "source");
  const term = cleanText(inputValue(input, "term"), 30).toLowerCase();

  return {
    q,
    company,
    level,
    major,
    niche,
    location,
    remote: inputBoolean(inputValue(input, "remote")),
    sponsorship: inputBoolean(inputValue(input, "sponsorship")),
    unrestricted: inputBoolean(inputValue(input, "unrestricted")),
    term: /^(spring|summer|fall|winter)-20\d\d$/.test(term) ? term : "",
    fresh: inputBoolean(inputValue(input, "fresh")),
    pay,
    sort: pay && pay !== "listed" && inputValue(input, "sort") === "pay" ? "pay" : "",
    source: isSourceId(sourceValue) ? sourceValue : "",
  };
}

/** Stable parameter order makes URLs and cursor/filter binding deterministic. */
export function serializeFilters(filtersInput: FilterInput = undefined): string {
  const filters = parseFilters(filtersInput);
  const params = new URLSearchParams();
  if (filters.level !== "all") params.set("level", filters.level);
  if (filters.q) params.set("q", filters.q);
  if (filters.company) params.set("company", filters.company);
  if (filters.major !== "all") params.set("major", filters.major);
  if (filters.niche !== "all") params.set("niche", filters.niche);
  if (filters.term) params.set("term", filters.term);
  if (filters.location) params.set("location", filters.location);
  if (filters.remote) params.set("remote", "true");
  if (filters.sponsorship) params.set("sponsorship", "true");
  if (filters.unrestricted) params.set("unrestricted", "true");
  if (filters.fresh) params.set("fresh", "true");
  if (filters.source) params.set("source", filters.source);
  if (filters.pay) params.set("pay", filters.pay);
  if (filters.sort) params.set("sort", filters.sort);
  return params.toString();
}

export function buildJobsUrl(filters: FilterInput = undefined): string {
  const query = serializeFilters(filters);
  return query ? `/jobs?${query}` : "/jobs";
}

export const parseJobFilters = parseFilters;
export const serializeJobFilters = serializeFilters;

type CursorPayload = {
  version: 5;
  asOf: string;
  evaluatedAt: string;
  snapshotRevision: string;
  tuple: FeedSortTuple;
  filtersKey: string;
};

export class InvalidCursorError extends Error {
  constructor(message = "The jobs cursor is invalid") {
    super(message);
    this.name = "InvalidCursorError";
  }
}

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(value: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length > 2_048) {
    throw new InvalidCursorError();
  }
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(
    Math.ceil(value.length / 4) * 4,
    "=",
  );
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    throw new InvalidCursorError();
  }
}

function validCanonicalIso(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    return new Date(value).toISOString() === value;
  } catch {
    return false;
  }
}

export function encodeJobCursor(payload: CursorPayload): string {
  const compact = [
    CURSOR_VERSION,
    payload.asOf,
    payload.evaluatedAt,
    payload.snapshotRevision,
    payload.tuple.ageBucketMs,
    payload.tuple.companyKey,
    payload.tuple.sortAt,
    payload.tuple.freshnessKind,
    payload.tuple.id,
    payload.filtersKey,
  ];
  return encodeBase64Url(JSON.stringify(compact));
}

export function decodeJobCursor(cursor: string): CursorPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeBase64Url(cursor));
  } catch (error) {
    if (error instanceof InvalidCursorError) throw error;
    throw new InvalidCursorError();
  }
  if (!Array.isArray(parsed) || parsed.length !== 10) throw new InvalidCursorError();
  const [
    version,
    asOf,
    evaluatedAt,
    snapshotRevision,
    ageBucketMs,
    companyKey,
    sortAt,
    freshnessKind,
    id,
    filtersKey,
  ] = parsed;
  if (
    version !== CURSOR_VERSION ||
    !validCanonicalIso(asOf) ||
    !validCanonicalIso(evaluatedAt) ||
    typeof snapshotRevision !== "string" ||
    !/^[a-f0-9]{16}$/.test(snapshotRevision) ||
    !Number.isSafeInteger(ageBucketMs) ||
    ageBucketMs < 0 ||
    typeof companyKey !== "string" ||
    companyKey.length > 160 ||
    !validCanonicalIso(sortAt) ||
    (freshnessKind !== "posted" && freshnessKind !== "reported" && freshnessKind !== "found") ||
    typeof id !== "string" ||
    id.length < 1 ||
    id.length > 128 ||
    typeof filtersKey !== "string" ||
    filtersKey.length > 600
  ) {
    throw new InvalidCursorError();
  }
  return {
    version: 5,
    asOf,
    evaluatedAt,
    snapshotRevision,
    tuple: { ageBucketMs, companyKey, sortAt, freshnessKind, id },
    filtersKey,
  };
}

type DemoCompany = {
  name: string;
  slug: string;
  logoText: string;
  logoTone: string;
};

const DEMO_COMPANIES: readonly DemoCompany[] = [
  { name: "Stripe", slug: "stripe", logoText: "ST", logoTone: "lilac" },
  { name: "Figma", slug: "figma", logoText: "FI", logoTone: "mint" },
  { name: "Notion", slug: "notion", logoText: "NO", logoTone: "ink" },
  { name: "Linear", slug: "linear", logoText: "LI", logoTone: "sand" },
  { name: "Duolingo", slug: "duolingo", logoText: "DU", logoTone: "sky" },
  { name: "Aesop", slug: "aesop", logoText: "AE", logoTone: "rose" },
  { name: "Gensler", slug: "gensler", logoText: "GE", logoTone: "mint" },
  { name: "Hootsuite", slug: "hootsuite", logoText: "HO", logoTone: "lilac" },
  { name: "NVIDIA", slug: "nvidia", logoText: "NV", logoTone: "sand" },
  { name: "Google", slug: "google", logoText: "GO", logoTone: "ink" },
  { name: "Apple", slug: "apple", logoText: "AP", logoTone: "rose" },
  { name: "Amazon", slug: "amazon", logoText: "AM", logoTone: "sky" },
  { name: "Microsoft", slug: "microsoft", logoText: "MS", logoTone: "mint" },
  { name: "Meta", slug: "meta", logoText: "ME", logoTone: "sand" },
  { name: "TikTok", slug: "tiktok", logoText: "TT", logoTone: "ink" },
  { name: "Cloudflare", slug: "cloudflare", logoText: "CF", logoTone: "lilac" },
  { name: "Capital One", slug: "capital-one", logoText: "CO", logoTone: "rose" },
  { name: "Palantir", slug: "palantir", logoText: "PA", logoTone: "sky" },
  { name: "Cisco", slug: "cisco", logoText: "CI", logoTone: "mint" },
  { name: "Tesla", slug: "tesla", logoText: "TE", logoTone: "sand" },
  { name: "SpaceX", slug: "spacex", logoText: "SX", logoTone: "ink" },
  { name: "Anduril", slug: "anduril", logoText: "AN", logoTone: "lilac" },
  { name: "Zoox", slug: "zoox", logoText: "ZO", logoTone: "sky" },
  { name: "Handshake", slug: "handshake", logoText: "HA", logoTone: "rose" },
  { name: "Goldman Sachs", slug: "goldman-sachs", logoText: "GS", logoTone: "mint" },
  { name: "JPMorgan Chase", slug: "jpmorgan-chase", logoText: "JP", logoTone: "sand" },
  { name: "Jane Street", slug: "jane-street", logoText: "JS", logoTone: "ink" },
  { name: "Optiver", slug: "optiver", logoText: "OP", logoTone: "lilac" },
  { name: "Vanguard", slug: "vanguard", logoText: "VA", logoTone: "rose" },
  { name: "Boeing", slug: "boeing", logoText: "BO", logoTone: "sky" },
  { name: "Northrop Grumman", slug: "northrop-grumman", logoText: "NG", logoTone: "mint" },
  { name: "RTX", slug: "rtx", logoText: "RT", logoTone: "sand" },
  { name: "L3Harris", slug: "l3harris", logoText: "L3", logoTone: "ink" },
  { name: "Intel", slug: "intel", logoText: "IN", logoTone: "lilac" },
  { name: "ByteDance", slug: "bytedance", logoText: "BD", logoTone: "rose" },
  { name: "Tencent", slug: "tencent", logoText: "TC", logoTone: "sky" },
  { name: "Accenture", slug: "accenture", logoText: "AC", logoTone: "mint" },
  { name: "Lockheed Martin", slug: "lockheed-martin", logoText: "LM", logoTone: "sand" },
  { name: "The Trade Desk", slug: "the-trade-desk", logoText: "TD", logoTone: "ink" },
  { name: "Oracle", slug: "oracle", logoText: "OR", logoTone: "lilac" },
  { name: "LinkedIn", slug: "linkedin", logoText: "LK", logoTone: "rose" },
  { name: "ServiceNow", slug: "servicenow", logoText: "SN", logoTone: "sky" },
  { name: "Palo Alto Networks", slug: "palo-alto-networks", logoText: "PN", logoTone: "mint" },
  { name: "Anthropic", slug: "anthropic", logoText: "AT", logoTone: "sand" },
  { name: "Formlabs", slug: "formlabs", logoText: "FL", logoTone: "ink" },
  { name: "WHOOP", slug: "whoop", logoText: "WH", logoTone: "lilac" },
  { name: "Expedia Group", slug: "expedia-group", logoText: "EX", logoTone: "rose" },
  { name: "John Deere", slug: "john-deere", logoText: "JD", logoTone: "sky" },
];

const DEMO_ROLES = [
  ["Marketing Intern", "Marketing"],
  ["Financial Analyst, New Grad", "Finance"],
  ["Product Design Intern", "Design"],
  ["Software Engineer, New Grad", "Engineering"],
  ["Operations Associate", "Operations"],
  ["Data Science Intern", "Data"],
  ["Customer Success Associate", "Customer Success"],
  ["Hardware Engineering Intern", "Engineering"],
  ["Research Associate, New Grad", "Research"],
  ["Product Management Intern", "Product"],
  ["Supply Chain Analyst", "Operations"],
  ["Security Engineer, New Grad", "Security"],
  ["People Operations Intern", "People"],
  ["Business Development Associate", "Sales"],
  ["UX Research Intern", "Design"],
  ["Cloud Engineer, New Grad", "Engineering"],
  ["Site Reliability Intern", "Engineering"],
  ["Quantitative Analyst Intern", "Finance"],
  ["Electrical Engineering Intern", "Engineering"],
  ["Mechanical Engineering Intern", "Engineering"],
  ["Civil Engineering Intern", "Engineering"],
  ["Aerospace Engineering Intern", "Engineering"],
  ["Manufacturing Engineering Intern", "Engineering"],
  ["Industrial Engineering Intern", "Engineering"],
  ["Materials Engineering Intern", "Engineering"],
  ["Consulting Intern", "Operations"],
  ["Accounting Intern", "Finance"],
] as const;

const DEMO_LOCATIONS = [
  "Denver, CO",
  "New York, NY",
  "San Francisco, CA",
  "Austin, TX",
  "Chicago, IL",
  "Boston, MA",
  "Seattle, WA",
  "Atlanta, GA",
  "Los Angeles, CA",
  "Washington, DC",
  "Portland, OR",
  "Raleigh, NC",
] as const;

const OFFICIAL_HOSTS: Record<Exclude<SourceId, "simplify" | "github-new-grad">, string> = {
  greenhouse: "boards.greenhouse.io",
  lever: "jobs.lever.co",
  ashby: "jobs.ashbyhq.com",
  workday: "timley-demo.wd3.myworkdayjobs.com",
  smartrecruiters: "jobs.smartrecruiters.com",
  icims: "careers-timley-demo.icims.com",
  jobvite: "jobs.jobvite.com",
};
const OFFICIAL_SOURCE_IDS = SOURCE_CATALOG
  .filter((source) => source.type === "official-ats")
  .map((source) => source.id) as Array<Exclude<SourceId, "simplify" | "github-new-grad">>;

function subtractMinutes(timestamp: string, minutes: number): string {
  return new Date(Date.parse(timestamp) - minutes * 60_000).toISOString();
}

function demoRawRecord(index: number, asOf: string): RawJobRecord {
  const source = SOURCE_CATALOG[index % SOURCE_CATALOG.length];
  const companyIndex = (index * 5) % DEMO_COMPANIES.length;
  const roleIndex = Math.floor(index / DEMO_COMPANIES.length) % DEMO_ROLES.length;
  const listingVariant = Math.floor(
    index / (DEMO_COMPANIES.length * DEMO_ROLES.length),
  );
  const company = DEMO_COMPANIES[companyIndex];
  const [title, category] = DEMO_ROLES[roleIndex];
  const roleLevel = (companyIndex + roleIndex + listingVariant) % 2 === 0
    ? "Internship"
    : "New grad";
  const workplace = listingVariant === 0
    ? "Remote"
    : listingVariant === 2
      ? "Hybrid"
      : "On-site";
  const locationIndex = (
    companyIndex + roleIndex * 3 + listingVariant * 5
  ) % DEMO_LOCATIONS.length;
  const location = workplace === "Remote"
    ? "Remote · United States"
    : DEMO_LOCATIONS[locationIndex];
  const requisitionId = `TL-${String(index + 1).padStart(6, "0")}`;
  const targetSource = source.type === "official-ats"
    ? source.id as Exclude<SourceId, "simplify" | "github-new-grad">
    : OFFICIAL_SOURCE_IDS[index % OFFICIAL_SOURCE_IDS.length];
  const atsHostname = OFFICIAL_HOSTS[targetSource];
  const postedAgeMinutes = 35 + index * 43;
  const firstSeenAgeMinutes = 12 + index * 7.75;
  const isKnownOldBackfill = index === 41 || index === 887 || index === 2_441;
  const firstSeenAt = subtractMinutes(
    asOf,
    isKnownOldBackfill ? 35 + (index % 30) : firstSeenAgeMinutes,
  );
  const lastSeenAt = subtractMinutes(asOf, Math.min(8, index % 9));
  const employerPostedAt =
    source.type === "official-ats" && index % 19 !== 5
      ? subtractMinutes(
          asOf,
          isKnownOldBackfill ? 80 * 24 * 60 + index % 90 : postedAgeMinutes,
        )
      : null;
  const compensation = index % 4 === 0
    ? roleLevel === "Internship"
      ? `$${26 + index % 8} to $${34 + index % 10}/hr`
      : `$${76 + index % 24}k to $${98 + index % 28}k/yr`
    : undefined;

  return {
    sourceRecordId: `${source.id}:${requisitionId}`,
    sourceId: source.id,
    companyName: company.name,
    canonicalEmployerId: company.slug,
    title: roleLevel === "Internship"
      ? title.replace(/, New Grad$/, "").replace(/Associate$/, "Intern")
      : title.replace(/ Intern$/, ", New Grad"),
    location,
    roleLevel,
    workplace,
    category,
    team: category,
    summary: `Join ${company.name} in an early-career ${category.toLowerCase()} role. This representative demo listing links out to an employer-style application page.`,
    compensation,
    sponsorship: index % 11 === 0 ? "Confirmed" : index % 7 === 0 ? "Not offered" : undefined,
    listedRestriction: index % 11 === 0 || index % 7 === 0
      ? undefined
      : index % 13 === 3 ? "US citizens only" : index % 13 === 6 ? "No sponsorship" : undefined,
    logoText: company.logoText,
    logoTone: company.logoTone,
    // example.com is intentionally used for this demo; its root is a stable
    // 200 response while the unique query keeps every application URL distinct.
    applicationUrl: `https://example.com/?job=${requisitionId.toLowerCase()}`,
    sourceUrl: `https://${atsHostname}/${company.slug}/jobs/${requisitionId}`,
    atsHostname,
    requisitionId,
    employerPostedAt,
    firstSeenAt,
    lastSeenAt,
    active: true,
  };
}

function aliasHostname(hostname: string): string {
  if (hostname === "boards.greenhouse.io") return "job-boards.greenhouse.io";
  if (hostname.includes(".wd3.myworkdayjobs.com")) {
    return hostname.replace(".wd3.", ".wd7.");
  }
  return `www.${hostname}`;
}

function duplicateCommunityRecord(
  original: RawJobRecord,
  index: number,
  asOf: string,
): RawJobRecord {
  const communityId: SourceId = index % 2 === 0 ? "simplify" : "github-new-grad";
  const mirroredApplicationUrl = new URL(original.applicationUrl);
  mirroredApplicationUrl.searchParams.set("utm_source", communityId);
  return {
    ...original,
    sourceRecordId: `${communityId}:mirror:${original.requisitionId}`,
    sourceId: communityId,
    companyName: `${original.companyName}, Inc.`,
    applicationUrl: mirroredApplicationUrl.toString(),
    atsHostname: aliasHostname(original.atsHostname ?? "boards.greenhouse.io"),
    // Even when a community record carries a date, dedupe treats it only as
    // discovery evidence and selects the official employer timestamp.
    employerPostedAt: subtractMinutes(asOf, 5),
    firstSeenAt: subtractMinutes(asOf, 20 + index),
    lastSeenAt: subtractMinutes(asOf, index % 4),
  };
}

export type DemoSnapshot = {
  asOf: string;
  /** Present when live reads fail and the feed is served from its last verified copy. */
  fallbackCapturedAt?: string;
  rawRecords: readonly RawJobRecord[];
  jobs: readonly CanonicalJob[];
};

const SNAPSHOT_CACHE = new Map<string, DemoSnapshot>();
const SNAPSHOT_REVISION_CACHE = new WeakMap<DemoSnapshot, string>();

// Refreshes reuse the objects of unchanged jobs, so their hashes carry over.
const JOB_REVISION_CACHE = new WeakMap<CanonicalJob, string>();

function getJobRevision(job: CanonicalJob): string {
  const cached = JOB_REVISION_CACHE.get(job);
  if (cached) return cached;
  const revision = fnv1a64([
    job.id,
    job.active ? "1" : "0",
    job.normalizedEmployer,
    job.companyName,
    job.title,
    job.location,
    job.roleLevel,
    job.workplace,
    job.eligibilityStatus ?? "",
    job.category,
    job.team ?? "",
    job.sponsorship ?? "",
    job.compensation ?? "",
    job.employerPostedAt ?? "",
    job.dateProvenance ?? "",
    job.firstSeenAt,
    job.contributingSourceIds.join(","),
    job.majorIds?.join(",") ?? "",
    job.nicheIds?.join(",") ?? "",
  ].join("\u001f"));
  JOB_REVISION_CACHE.set(job, revision);
  return revision;
}

function getSnapshotRevision(snapshot: DemoSnapshot): string {
  const cached = SNAPSHOT_REVISION_CACHE.get(snapshot);
  if (cached) return cached;
  const revision = fnv1a64(snapshot.jobs.map(getJobRevision).join(""));
  SNAPSHOT_REVISION_CACHE.set(snapshot, revision);
  return revision;
}

/** Compute a value once per snapshot. Snapshots are immutable and replaced every few minutes. */
function oncePerSnapshot<Value>(compute: (snapshot: DemoSnapshot) => Value): (snapshot: DemoSnapshot) => Value {
  const values = new WeakMap<DemoSnapshot, { value: Value }>();
  return (snapshot) => {
    const known = values.get(snapshot);
    if (known) return known.value;
    const value = compute(snapshot);
    values.set(snapshot, { value });
    return value;
  };
}

export function getDemoSnapshotAt(now: string | Date = new Date()): string {
  const date = asDate(now, "now");
  date.setUTCMinutes(0, 0, 0);
  date.setUTCHours(date.getUTCHours() - 2);
  return date.toISOString();
}

/** Deterministic for a supplied asOf; no random data or request-time reordering. */
export function createDemoSnapshot(asOfInput: string | Date): DemoSnapshot {
  const asOf = canonicalTimestamp(asOfInput, "asOf");
  const cached = SNAPSHOT_CACHE.get(asOf);
  if (cached) return cached;

  const baseRecords = Array.from(
    { length: DEMO_CANONICAL_JOB_COUNT },
    (_, index) => demoRawRecord(index, asOf),
  );
  const duplicateIndexes = [0, 3, 14, 72, 311, 808, 1_207, 1_999, 2_407, 3_105, 4_004];
  const mirrorRecords = duplicateIndexes.map((index, mirrorIndex) =>
    duplicateCommunityRecord(baseRecords[index], mirrorIndex, asOf),
  );
  const rawRecords = [...baseRecords, ...mirrorRecords];
  const jobs = sortJobsNewestFirst(deduplicateJobs(rawRecords, { now: asOf }));
  if (jobs.length !== DEMO_CANONICAL_JOB_COUNT) {
    throw new Error(
      `Demo fixture expected ${DEMO_CANONICAL_JOB_COUNT} canonical jobs; received ${jobs.length}`,
    );
  }
  const snapshot: DemoSnapshot = Object.freeze({
    asOf,
    rawRecords: Object.freeze(rawRecords),
    jobs: Object.freeze(jobs),
  });
  SNAPSHOT_CACHE.set(asOf, snapshot);
  while (SNAPSHOT_CACHE.size > 4) {
    const oldestKey = SNAPSHOT_CACHE.keys().next().value;
    if (typeof oldestKey === "string") SNAPSHOT_CACHE.delete(oldestKey);
    else break;
  }
  return snapshot;
}

function resolveSnapshot(
  asOf: string | Date | undefined,
  now: string | Date,
): DemoSnapshot {
  return createDemoSnapshot(asOf ?? getDemoSnapshotAt(now));
}

function normalizeForSearch(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase("en-US")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function normalizeTechnicalSearchText(value: string): string {
  return normalizeForSearch(
    value
      .replace(/\bc\+\+(?=\b|\s|$)/gi, " cplusplus ")
      .replace(/\bc#(?=\b|\s|$)/gi, " csharp ")
      .replace(/(?:^|\s)\.net(?=\b|\s|$)/gi, " dotnet ")
      .replace(/\bdot\s+net\b/gi, " dotnet "),
  );
}

const US_STATE_ALIASES = [
  ["alabama", "al"], ["alaska", "ak"], ["arizona", "az"], ["arkansas", "ar"],
  ["california", "ca"], ["colorado", "co"], ["connecticut", "ct"], ["delaware", "de"],
  ["florida", "fl"], ["georgia", "ga"], ["hawaii", "hi"], ["idaho", "id"],
  ["illinois", "il"], ["indiana", "in"], ["iowa", "ia"], ["kansas", "ks"],
  ["kentucky", "ky"], ["louisiana", "la"], ["maine", "me"], ["maryland", "md"],
  ["massachusetts", "ma"], ["michigan", "mi"], ["minnesota", "mn"], ["mississippi", "ms"],
  ["missouri", "mo"], ["montana", "mt"], ["nebraska", "ne"], ["nevada", "nv"],
  ["new hampshire", "nh"], ["new jersey", "nj"], ["new mexico", "nm"], ["new york", "ny"],
  ["north carolina", "nc"], ["north dakota", "nd"], ["ohio", "oh"], ["oklahoma", "ok"],
  ["oregon", "or"], ["pennsylvania", "pa"], ["rhode island", "ri"], ["south carolina", "sc"],
  ["south dakota", "sd"], ["tennessee", "tn"], ["texas", "tx"], ["utah", "ut"],
  ["vermont", "vt"], ["virginia", "va"], ["washington", "wa"], ["west virginia", "wv"],
  ["wisconsin", "wi"], ["wyoming", "wy"], ["district of columbia", "dc"],
] as const;
const US_STATE_ABBREVIATION_BY_NAME: ReadonlyMap<string, string> = new Map(US_STATE_ALIASES);
const US_STATE_NAME_BY_ABBREVIATION: ReadonlyMap<string, string> = new Map(
  US_STATE_ALIASES.map(([name, abbreviation]) => [abbreviation, name]),
);
const US_STATE_NAME_PATTERN = new RegExp(
  `\\b(?:${US_STATE_ALIASES
    .map(([name]) => name)
    .sort((a, b) => b.length - a.length)
    .join("|")})\\b`,
  "g",
);

/** Normalizes common location aliases for duplicate detection without hiding the display value. */
export function normalizeLocationForIdentity(value: string): string {
  return normalizeForSearch(value)
    .replace(/\bunited states(?: of america)?\b/g, "us")
    .replace(/\bu s a?\b/g, "us")
    .replace(US_STATE_NAME_PATTERN, (name) =>
      US_STATE_ABBREVIATION_BY_NAME.get(name) ?? name
    )
    .trim()
    .replace(/\s+/g, " ");
}

function postalCodesInLocation(value: string): Set<string> {
  const postalCodes = new Set<string>();
  const delimitedCode = /(?:^|[,(/|])\s*([A-Z]{2})(?=\s*(?:$|[-,)/|]|\d{5}|\bor\s+[Rr]emote\b))/g;
  for (const match of value.matchAll(delimitedCode)) postalCodes.add(match[1].toLowerCase());
  const trailingCode = value.match(/\b([A-Z]{2})(?:\s+\d{5}(?:-\d{4})?)?\s*$/);
  if (trailingCode) postalCodes.add(trailingCode[1].toLowerCase());
  return postalCodes;
}

function locationSearchText(value: string): string {
  const original = normalizeForSearch(value);
  const canonical = normalizeLocationForIdentity(value);
  const expansions = new Set([original, canonical]);
  const postalCodes = postalCodesInLocation(value);
  for (const postalCode of postalCodes) {
    const stateName = US_STATE_NAME_BY_ABBREVIATION.get(postalCode);
    if (stateName) expansions.add(stateName);
  }
  return [...expansions].join(" ");
}

type SearchClause = { phrase: boolean; value: string };

function searchClauses(query: string): SearchClause[] {
  const clauses: SearchClause[] = [];
  const prepared = query
    .replace(/\bdot\s+net\b/gi, "dotnet")
    .replace(/\bon\s*(?:-|\s)\s*site\b/gi, "onsite");
  for (const match of prepared.matchAll(/"([^"]+)"|(\S+)/g)) {
    const value = normalizeTechnicalSearchText(match[1] ?? match[2] ?? "");
    if (value) clauses.push({ phrase: Boolean(match[1]), value });
  }
  return clauses;
}

const EXACT_TECHNICAL_TERMS = new Set(["cplusplus", "csharp", "dotnet", "sre"]);

type SearchText = { fields: readonly string[]; words: readonly string[] };
const SEARCH_TEXT_CACHE = new WeakMap<CanonicalJob, SearchText>();

/** A job's normalized searchable text, prepared once and shared by every query. */
function searchTextFor(job: CanonicalJob): SearchText {
  const cached = SEARCH_TEXT_CACHE.get(job);
  if (cached) return cached;
  const fields = [
    job.title,
    job.companyName,
    job.category,
    job.team ?? "",
    locationSearchText(job.location),
    job.roleLevel === "New grad" ? "new grad graduate entry level" : "intern internship",
    /\bsoftware\s+engineer/i.test(job.title) ? "swe" : "",
    /\bmachine\s+learning/i.test(job.title) ? "ml" : "",
    /\bsite\s+reliability/i.test(`${job.title} ${job.team ?? ""}`) ? "sre" : "",
  ].map(normalizeTechnicalSearchText);
  const text = { fields, words: [...new Set(fields.join(" ").split(" ").filter(Boolean))] };
  SEARCH_TEXT_CACHE.set(job, text);
  return text;
}

function searchClauseMatches(clause: SearchClause, text: SearchText): boolean {
  if (clause.phrase) {
    return text.fields.some((field) => ` ${field} `.includes(` ${clause.value} `));
  }
  return clause.value.split(" ").filter(Boolean).every((term) =>
    text.words.some((word) =>
      EXACT_TECHNICAL_TERMS.has(term) || term.length <= 2
        ? word === term
        : word.startsWith(term)
    )
  );
}

const WORKPLACE_TERMS: ReadonlyMap<string, CanonicalJob["workplace"]> = new Map([
  ["remote", "Remote"], ["hybrid", "Hybrid"], ["onsite", "On-site"], ["on site", "On-site"],
]);

/** Parse a search once, then test it against any number of jobs. */
function keywordMatcher(query: string): (job: CanonicalJob) => boolean {
  const workplaces: CanonicalJob["workplace"][] = [];
  const clauses: SearchClause[] = [];
  for (const clause of searchClauses(query)) {
    const workplace = clause.phrase ? undefined : WORKPLACE_TERMS.get(clause.value);
    if (workplace) workplaces.push(workplace);
    // Normalizing can expose another alias, such as dot_net becoming "dot net".
    else clauses.push(...searchClauses(clause.phrase ? `"${clause.value}"` : clause.value));
  }
  return (job) => {
    if (workplaces.some((workplace) => job.workplace !== workplace)) return false;
    if (!clauses.length) return true;
    const text = searchTextFor(job);
    return clauses.every((clause) => searchClauseMatches(clause, text));
  };
}

// Keep state directory counts and search results on the same matching rule.
// Prepare each unique location once instead of normalizing it for every state.
const statePatterns = new Map(US_STATE_ALIASES.map(([name, code]) =>
  [code as string, new RegExp(`(?:^| )${name}(?= |$)( [a-z]{2}(?= |$))?`, "g")] as const,
));

function locationStateMatcher(location: string) {
  const original = normalizeForSearch(location);
  const postalCodes = postalCodesInLocation(location);
  return (code: string) => {
    if (postalCodes.has(code)) return true;
    const name = US_STATE_NAME_BY_ABBREVIATION.get(code);
    if (!name || !original.includes(name)) return false;
    // A state name directly followed by another state's code is a city ("Washington, DC").
    for (const match of original.matchAll(statePatterns.get(code)!)) {
      if (!match[1] || !postalCodes.has(match[1].trim())) return true;
    }
    return false;
  };
}

type LocationText = { matchesState: (code: string) => boolean; words: () => readonly string[] };

function prepareLocation(location: string): LocationText {
  let words: string[] | undefined;
  return {
    matchesState: locationStateMatcher(location),
    words: () => words ??= normalizeForSearch(locationSearchText(location)).split(" ").filter(Boolean),
  };
}

const LOCATION_TEXT_CACHE = new WeakMap<CanonicalJob, LocationText>();

function locationTextFor(job: CanonicalJob): LocationText {
  let text = LOCATION_TEXT_CACHE.get(job);
  if (!text) LOCATION_TEXT_CACHE.set(job, text = prepareLocation(job.location));
  return text;
}

function locationTerms(query: string): string[] {
  return normalizeForSearch(query).split(" ").filter(Boolean);
}

function locationMatches(terms: readonly string[], location: LocationText): boolean {
  return terms.every((term) => US_STATE_NAME_BY_ABBREVIATION.has(term)
    ? location.matchesState(term)
    : location.words().some((word) => term.length <= 2 ? word === term : word.startsWith(term)));
}

function matchesMajor(job: CanonicalJob, major: JobMajorFilter): boolean {
  if (major === "all") return true;
  if (job.majorIds) return job.majorIds.includes(major);

  const title = normalizeForSearch(job.title);
  const category = normalizeForSearch(job.category);

  if (major === "computer-science") {
    return (
      category === "data" ||
      category === "security" ||
      /\b(software|cloud|data|security|machine learning|site reliability|devops|quant|quantitative|trading)\b/.test(title)
    );
  }

  if (major === "engineering") {
    return /\b(hardware|firmware|embedded|electrical|electronics|mechanical|civil|structural|aerospace|aeronautical|manufacturing|industrial|materials|robotics|chemical|biomedical|construction|quality engineering|systems engineering)\b/.test(title);
  }

  return (
    ["finance", "marketing", "operations", "product", "sales"].includes(category) ||
    /\b(product management|product manager|product marketing|product strategy|business|finance|financial|marketing|sales|operations|supply chain|logistics|procurement|consulting|consultant|accounting|audit|investment banking|asset management|wealth management|private equity|venture capital|quant|quantitative|trading)\b/.test(title)
  );
}

function matchesNiche(job: CanonicalJob, niche: string): boolean {
  if (niche === "all") return true;
  if (job.nicheIds) return job.nicheIds.includes(niche);

  const title = normalizeForSearch(job.title);
  const category = normalizeForSearch(job.category);

  switch (niche) {
    case "software-engineering":
      return /\bsoftware\b/.test(title);
    case "cloud-infra":
      return /\b(cloud|infrastructure|platform|devops|site reliability)\b/.test(title);
    case "site-reliability":
      return /\b(site reliability|sre)\b/.test(title);
    case "data-ml":
      return category === "data" || /\b(data|machine learning|ml|ai)\b/.test(title);
    case "security":
      return category === "security" || /\bsecurity\b/.test(title);
    case "quant":
      return /\b(quant|quantitative|trading)\b/.test(title);
    case "hardware-firmware":
      return /\b(hardware|firmware|embedded|fpga|asic|silicon|semiconductor)\b/.test(title);
    case "electrical":
      return /\b(electrical|electronics|power systems|controls|embedded systems)\b/.test(title);
    case "mechanical":
      return /\b(mechanical|mechanic|hvac|thermal|fluid systems)\b/.test(title);
    case "civil":
      return /\b(civil|structural|geotechnical|construction|transportation engineering)\b/.test(title);
    case "aerospace":
      return /\b(aerospace|aeronautical|avionics|propulsion|flight systems|spacecraft)\b/.test(title);
    case "manufacturing":
      return /\b(manufacturing|manufacturability|production engineer|quality engineer|process engineer)\b/.test(title);
    case "industrial":
      return /\b(industrial|systems engineering|operations research)\b/.test(title);
    case "materials":
      return /\b(material|materials|metallurgy|polymer|electrochemistry)\b/.test(title);
    case "finance":
      return category === "finance" || /\b(finance|financial|investment banking|asset management|wealth management|private equity|venture capital|quant|trading)\b/.test(title);
    case "consulting":
      return /\b(consulting|consultant|advisory|strategy intern)\b/.test(title);
    case "accounting":
      return /\b(accounting|accountant|audit|auditor|tax)\b/.test(title);
    case "operations":
      return category === "operations" && !/\bsupply chain\b/.test(title);
    case "product":
      return category === "product" || /\bproduct management\b/.test(title);
    case "marketing":
      return category === "marketing" || /\b(marketing|brand|communications)\b/.test(title);
    case "supply-chain":
      return /\b(supply chain|logistics|procurement)\b/.test(title);
    default:
      return false;
  }
}

/** Window for the "New" badge and the `fresh` filter. */
export const NEW_LISTING_WINDOW_MS = DAY_MS;

function isNewListing(job: CanonicalJob, now: string | Date): boolean {
  const found = Date.parse(job.firstSeenAt);
  const reference = typeof now === "string" ? Date.parse(now) : now.getTime();
  return Number.isFinite(found) && Number.isFinite(reference) &&
    found <= reference && reference - found < NEW_LISTING_WINDOW_MS;
}

/**
 * Posting age, in days, after which a listing is tagged "may be closed".
 * The public feed already hides postings older than 90 days (RETENTION_DAYS),
 * so this flags the oldest third of what visitors can still see.
 */
export const STALE_LISTING_DAYS = 60;

/** Display-only: true when the source's posting date is STALE_LISTING_DAYS or more old. */
export function isPossiblyClosed(job: CanonicalJob, now: string | Date): boolean {
  if (!job.employerPostedAt) return false;
  const posted = Date.parse(job.employerPostedAt);
  const reference = typeof now === "string" ? Date.parse(now) : now.getTime();
  return Number.isFinite(posted) && Number.isFinite(reference) &&
    reference - posted >= STALE_LISTING_DAYS * DAY_MS;
}

// Keep the season next to its year. A graduation year elsewhere in a title
// is not evidence that the internship starts then.
function titleTerms(title: string): string[] {
  const terms: string[] = [];
  const pattern = /\b(?:(spring|summer|fall|autumn|winter)[ ,/-]*(?:20|['’])(\d{2})|20(\d{2})[ ,/-]*(spring|summer|fall|autumn|winter))\b/gi;
  for (const match of title.matchAll(pattern)) {
    const season = (match[1] ?? match[4]).toLowerCase().replace("autumn", "fall");
    terms.push(season + "-20" + (match[2] ?? match[3]));
  }
  // Some employers put the program year before the role, as in
  // "2027 Engineering Summer Internship". Skip ambiguous graduation dates.
  if (!terms.length && !/\b(?:graduat\w*|class of)\b/i.test(title)) {
    const program = title.match(/^\s*(20\d{2})\b[^0-9]*?\b(spring|summer|fall|autumn|winter)\b/i);
    if (program) terms.push(program[2].toLowerCase().replace("autumn", "fall") + "-" + program[1]);
  }
  return terms;
}

/** Only suggest terms actually mentioned in public listings. */
export const getJobTerms = oncePerSnapshot((snapshot): string[] => {
  const terms = new Set<string>();
  for (const job of snapshot.jobs) {
    if (!job.active || job.firstSeenAt > snapshot.asOf || !isPubliclyEligible(job)) continue;
    for (const term of titleTerms(job.title)) terms.add(term);
  }
  const order = ["winter", "spring", "summer", "fall"];
  function rank(term: string) {
    const [season, year] = term.split("-");
    return Number(year) * 4 + order.indexOf(season);
  }
  return [...terms].sort((a, b) => rank(a) - rank(b));
});

export type PayScale = { unit: "hour" | "year"; min: number; max: number };

const PAY_AMOUNT = String.raw`(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s*(k)?`;
const PAY_RATE = new RegExp(
  String.raw`^(?:USD\s*)?(\$)?\s*${PAY_AMOUNT}(?:\s*(?:[-–—]|to)\s*\$?\s*${PAY_AMOUNT})?\s*(USD)?\s*` +
  String.raw`(?:(?:\/|per\s+|an?\s+)?\s*(hour|hr|yr|year)|((?:hour|annual|year)ly))$`, "i");

// Only compare explicit hourly and annual figures. A missing cadence, other
// currency, ambiguous thousands suffix or reversed range stays out of statistics.
export function parsePay(raw?: string): PayScale | undefined {
  if (typeof raw !== "string") return;
  // Some employers run on into their benefits after the figure.
  const text = raw.trim().split(/\s+[•·|]\s+|\n/)[0];
  if (text.length > 128) return;
  const match = PAY_RATE.exec(text);
  if (!match || !(match[1] || match[8]) || (match[5] && Boolean(match[4]) !== Boolean(match[7]))) return;
  const amount = (whole: string, decimal = "", k?: string) =>
    Number(whole.replaceAll(",", "") + decimal) * (k ? 1000 : 1);
  const min = amount(match[2], match[3], match[4]);
  const max = match[5] ? amount(match[5], match[6], match[7]) : min;
  const unit = /^h/i.test(match[9] ?? match[10]) ? "hour" : "year";
  if (min <= 0 || min > max || (unit === "hour" ? max > 1000 : min < 1000 || max > 10_000_000)) return;
  return { unit, min, max };
}

function payMatches(job: CanonicalJob, filter: string) {
  if (filter === "listed") return Boolean(job.compensation?.trim() && /\d/.test(job.compensation));
  const scale = parsePay(job.compensation);
  const [unit, floor = "0"] = filter.split("-");
  return scale?.unit === unit && scale.min >= Number(floor);
}

export type PaySummary = {
  total: number;
  listed: number;
  hour: PayBand;
  year: PayBand;
  through: string;
  cached: boolean;
};

export type PayBand = {
  count: number;
  median: number | null;
  steps: { floor: number; count: number }[];
};

function summarizePay(values: number[], floors: number[]): PayBand {
  values.sort((a, b) => a - b);
  const n = values.length;
  return {
    count: n,
    median: n ? (values[Math.floor((n - 1) / 2)] + values[Math.floor(n / 2)]) / 2 : null,
    steps: floors.map(floor => ({ floor, count: values.filter(value => value >= floor).length })),
  };
}

export function getPaySummary(snapshot: DemoSnapshot, level: JobLevelFilter = "all"): PaySummary {
  const summaries = paySummaries(snapshot);
  let summary = summaries.get(level);
  if (!summary) summaries.set(level, summary = summarizePayFor(snapshot, level));
  return summary;
}

const paySummaries = oncePerSnapshot(() => new Map<JobLevelFilter, PaySummary>());

function summarizePayFor(snapshot: DemoSnapshot, level: JobLevelFilter): PaySummary {
  let total = 0, listed = 0;
  const hour: number[] = [], year: number[] = [];
  for (const job of snapshot.jobs) {
    if (!job.active || job.firstSeenAt > snapshot.asOf || !isPubliclyEligible(job)) continue;
    if (level === "internship" && job.roleLevel !== "Internship" || level === "new-grad" && job.roleLevel !== "New grad") continue;
    total++;
    if (!payMatches(job, "listed")) continue;
    listed++;
    const pay = parsePay(job.compensation);
    if (pay) (pay.unit === "hour" ? hour : year).push(pay.min);
  }
  return {
    total, listed,
    hour: summarizePay(hour, [15, 20, 25, 30, 40, 50]),
    year: summarizePay(year, [50000, 60000, 75000, 90000, 100000, 125000]),
    through: snapshot.fallbackCapturedAt ?? snapshot.asOf,
    cached: !!snapshot.fallbackCapturedAt,
  };
}

/** Prepare the filters once; the returned test runs for every job in the feed. */
function filterMatcher(filters: JobFilters, evaluatedAt: string): (job: CanonicalJob) => boolean {
  const company = filters.company ? normalizeEmployer(filters.company) : undefined;
  const places = filters.location ? locationTerms(filters.location) : undefined;
  const matchesKeywords = filters.q ? keywordMatcher(filters.q) : undefined;
  return (job) => {
    if (filters.pay && !payMatches(job, filters.pay)) return false;
    if (filters.term && !titleTerms(job.title).includes(filters.term)) return false;
    if (filters.fresh && (!isNewListing(job, evaluatedAt) || isPossiblyClosed(job, evaluatedAt))) return false;
    if (company !== undefined && normalizeEmployer(job.companyName) !== company) return false;
    if (
      filters.level === "internship" && job.roleLevel !== "Internship" ||
      filters.level === "new-grad" && job.roleLevel !== "New grad"
    ) {
      return false;
    }
    if (!matchesMajor(job, filters.major) || !matchesNiche(job, filters.niche)) {
      return false;
    }
    if (filters.remote && job.workplace !== "Remote") return false;
    if (filters.sponsorship && job.sponsorship !== "Confirmed") return false;
    if (
      filters.unrestricted &&
      (job.listedRestriction || job.sponsorship === "Not offered")
    ) {
      return false;
    }
    if (
      filters.source &&
      !job.contributingSourceIds.includes(filters.source as SourceId)
    ) {
      return false;
    }
    if (places && !locationMatches(places, locationTextFor(job))) return false;
    return !matchesKeywords || matchesKeywords(job);
  };
}

/** Found-time labels only show for roles Timley first saw within this many days. */
export const FOUND_TIME_DAYS = 7;

/** Display-only: the found-time label when it adds something the posting date doesn't. */
export function foundTimeLabel(job: CanonicalJob, now: string | Date): string | undefined {
  if (!job.employerPostedAt) return undefined;
  const found = Date.parse(job.firstSeenAt);
  const reference = asDate(now, "now").getTime();
  if (!Number.isFinite(found) || found > reference || reference - found >= FOUND_TIME_DAYS * DAY_MS) {
    return undefined;
  }
  return relativeDateLabel(job.firstSeenAt, now);
}

function toListItem(job: CanonicalJob, now: string | Date): JobListItem {
  const freshness = getFreshness(job, now);
  const reportedAfterDiscovery = Boolean(
    job.dateProvenance === "source-reported" &&
    job.employerPostedAt &&
    Date.parse(job.employerPostedAt) - Date.parse(job.firstSeenAt) > DAY_MS,
  );
  return {
    id: job.id,
    company: job.companyName,
    title: job.title,
    location: job.location,
    freshnessLabel: freshness.label,
    freshnessKind: freshness.kind,
    roleLevel: job.roleLevel,
    workplace: job.workplace,
    compensation: job.compensation,
    payScale: parsePay(job.compensation),
    sponsorship: job.sponsorship,
    listedRestriction: job.sponsorship ? undefined : job.listedRestriction,
    logoText: job.logoText,
    logoTone: job.logoTone,
    companyDomain: job.companyDomain,
    applyUrl: job.applicationUrl,
    evidenceUrl: job.evidenceUrl,
    evidenceCheckedAt: job.evidenceCheckedAt,
    deadline: job.deadline,
    degrees: job.degrees,
    requirements: job.requirements,
    legacyIds: job.legacyIds,
    sourceNames: [...(job.sourceLabels ?? job.contributingSourceIds.map((sourceId) => sourceFor(sourceId).name))],
    team: job.team,
    summary: job.summary,
    titleIncomplete: job.titleQuality === "truncated" || isTruncatedJobTitle(job.title),
    eligibilityNeedsReview: job.eligibilityStatus === "review",
    dateProvenance: job.dateProvenance,
    possibleRepost: reportedAfterDiscovery,
    postedAt: job.employerPostedAt,
    postedAtPrecision: job.employerPostedAt ? freshness.precision : undefined,
    firstSeenAt: job.firstSeenAt,
    lastSeenAt: job.lastSeenAt,
    lastCheckedAt: job.lastCheckedAt,
    isNew: isNewListing(job, now),
    foundLabel: foundTimeLabel(job, now),
    possiblyClosed: isPossiblyClosed(job, now),
  };
}

function normalizeLimit(limit: number | undefined): number {
  if (limit === undefined) return DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
    throw new RangeError(`limit must be an integer between 1 and ${MAX_PAGE_SIZE}`);
  }
  return limit;
}

export type QueryOptions = {
  cursor?: string | null;
  limit?: number;
  asOf?: string | Date;
  now?: string | Date;
  snapshot?: DemoSnapshot;
};

/**
 * Server-style, snapshot-stable keyset pagination. Filtering happens before
 * ordering and slicing; the complete job collection is never returned.
 */
export function queryJobs(
  filtersInput: FilterInput = undefined,
  options: QueryOptions = {},
): JobPage {
  const filters = parseFilters(filtersInput);
  const filtersKey = serializeFilters(filters);
  const limit = normalizeLimit(options.limit);
  const requestedNow = canonicalTimestamp(options.now ?? new Date(), "now");
  const decodedCursor = options.cursor ? decodeJobCursor(options.cursor) : null;
  if (decodedCursor && decodedCursor.filtersKey !== filtersKey) {
    throw new InvalidCursorError("The cursor does not belong to these filters");
  }
  if (
    decodedCursor &&
    options.asOf &&
    canonicalTimestamp(options.asOf, "asOf") !== decodedCursor.asOf
  ) {
    throw new InvalidCursorError("The cursor does not belong to this snapshot");
  }

  const asOf = decodedCursor?.asOf ?? canonicalTimestamp(
    options.asOf ?? options.snapshot?.asOf ?? getDemoSnapshotAt(requestedNow),
    "asOf",
  );
  const evaluatedAt = decodedCursor?.evaluatedAt ?? requestedNow;
  const snapshot = options.snapshot ?? resolveSnapshot(asOf, evaluatedAt);
  if (decodedCursor && snapshot.asOf !== decodedCursor.asOf) {
    throw new InvalidCursorError("The cursor does not belong to this snapshot");
  }
  const matches = filterMatcher(filters, evaluatedAt);
  const snapshotRevision = getSnapshotRevision(snapshot);
  if (decodedCursor && snapshotRevision !== decodedCursor.snapshotRevision) {
    throw new InvalidCursorError("The jobs changed since this page was loaded");
  }
  const filteredJobs = sortJobsForFeed(
    snapshot.jobs.filter(
      (job) =>
        job.active &&
        job.firstSeenAt <= asOf &&
        isPubliclyEligible(job) &&
        matches(job),
    ),
    evaluatedAt,
  );
  // A unit-specific filter is required for pay order. Equal floors retain
  // the stable newest-first order. The cursor pins the full snapshot revision.
  if (filters.sort === "pay") {
    const amounts = new Map(filteredJobs.map(job => [job.id, parsePay(job.compensation)!.min]));
    filteredJobs.sort((a, b) => amounts.get(b.id)! - amounts.get(a.id)!);
  }
  const previous = decodedCursor ? filteredJobs.findIndex(job =>
    compareFeedSortTuples(getFeedSortTuple(job, evaluatedAt), decodedCursor.tuple) === 0) : -1;
  if (decodedCursor && previous < 0) throw new InvalidCursorError("The last job has changed");
  const afterCursor = filteredJobs.slice(previous + 1);
  const window = afterCursor.slice(0, limit + 1);
  const pageJobs = window.slice(0, limit);
  const hasMore = window.length > limit;
  const lastJob = pageJobs.at(-1);
  const nextCursor = hasMore && lastJob
      ? encodeJobCursor({
        version: 5,
        asOf,
        evaluatedAt,
        snapshotRevision,
        tuple: getFeedSortTuple(lastJob, evaluatedAt),
        filtersKey,
      })
    : null;

  return {
    items: pageJobs.map((job) => toListItem(job, evaluatedAt)),
    nextCursor,
    total: filteredJobs.length,
    asOf,
    evaluatedAt,
    filters,
  };
}

/**
 * RSS order: the jobs Timley found most recently come first, with the same
 * filters and visibility rules as `queryJobs`. The `/jobs` order groups each
 * day by company A to Z, so with a capped feed, employers late in the alphabet
 * could miss a busy day's new roles entirely.
 */
export function getNewestFoundJobs(
  filtersInput: FilterInput = undefined,
  options: { limit?: number; now?: string | Date; snapshot?: DemoSnapshot } = {},
): { items: JobListItem[]; asOf: string } {
  const filters = parseFilters(filtersInput);
  const now = canonicalTimestamp(options.now ?? new Date(), "now");
  const asOf = canonicalTimestamp(
    options.snapshot?.asOf ?? getDemoSnapshotAt(now),
    "asOf",
  );
  const snapshot = options.snapshot ?? resolveSnapshot(asOf, now);
  const matches = filterMatcher(filters, now);
  const found = snapshot.jobs.filter(
    (job) =>
      job.active &&
      job.firstSeenAt <= asOf &&
      isPubliclyEligible(job) &&
      matches(job),
  );
  // Like Newest listings: roles posted 60+ days ago (e.g. a backfill Timley just
  // found) come after every current one instead of crowding out new postings.
  const items = sortJobsBy(
    found,
    (job) => ({ firstSeenAt: job.firstSeenAt, id: job.id, possiblyClosed: isPossiblyClosed(job, now) }),
    (a, b) => Number(a.possiblyClosed) - Number(b.possiblyClosed) || compareDiscovery(a, b),
  )
    .slice(0, normalizeLimit(options.limit))
    .map((job) => toListItem(job, now));
  return { items, asOf };
}

/** The longest gap the "new since my last visit" inbox will catch up on. */
export const CATCH_UP_DAYS = 7;
/** With no new discovery for this long, the served data may lag the sources. */
export const QUIET_FEED_HOURS = 48;
const DISCOVERY_CURSOR_TAG = "d1";

export type DiscoveryFreshness = "current" | "fallback" | "quiet";

export type DiscoveryPage = {
  items: JobListItem[];
  nextCursor: string | null;
  total: number;
  asOf: string;
  /** Discoveries up to this time are in the data that answered the request. */
  coveredThrough: string;
  /** Newest discovery time in the whole public feed, for staleness checks. */
  latestFoundAt: string | null;
  freshness: DiscoveryFreshness;
  /** The effective lower bound (exclusive) after the catch-up clamp. */
  since: string;
  clamped: boolean;
  filters: JobFilters;
};

type DiscoveryCursor = {
  asOf: string;
  revision: string;
  since: string;
  filtersKey: string;
  firstSeenAt: string;
  id: string;
};

const LATEST_FOUND_CACHE = new WeakMap<DemoSnapshot, string | null>();

function latestFoundAt(snapshot: DemoSnapshot): string | null {
  if (LATEST_FOUND_CACHE.has(snapshot)) return LATEST_FOUND_CACHE.get(snapshot) ?? null;
  let latest: string | null = null;
  for (const job of snapshot.jobs) {
    if (job.active && job.firstSeenAt <= snapshot.asOf && isPubliclyEligible(job) &&
      (!latest || job.firstSeenAt > latest)) latest = job.firstSeenAt;
  }
  LATEST_FOUND_CACHE.set(snapshot, latest);
  return latest;
}

function encodeDiscoveryCursor(cursor: DiscoveryCursor): string {
  return encodeBase64Url(JSON.stringify([
    DISCOVERY_CURSOR_TAG, cursor.asOf, cursor.revision, cursor.since,
    cursor.filtersKey, cursor.firstSeenAt, cursor.id,
  ]));
}

export function decodeDiscoveryCursor(value: string): DiscoveryCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeBase64Url(value));
  } catch {
    throw new InvalidCursorError();
  }
  if (!Array.isArray(parsed) || parsed.length !== 7) throw new InvalidCursorError();
  const [tag, asOf, revision, since, filtersKey, firstSeenAt, id] = parsed;
  if (
    tag !== DISCOVERY_CURSOR_TAG ||
    !validCanonicalIso(asOf) || !validCanonicalIso(since) || !validCanonicalIso(firstSeenAt) ||
    typeof revision !== "string" || !/^[a-f0-9]{16}$/.test(revision) ||
    typeof filtersKey !== "string" || filtersKey.length > 600 ||
    typeof id !== "string" || id.length < 1 || id.length > 128
  ) {
    throw new InvalidCursorError();
  }
  return { asOf, revision, since, filtersKey, firstSeenAt, id };
}

/** Newest discovery first; the ID breaks ties so pages never skip or repeat. */
function compareDiscovery(a: { firstSeenAt: string; id: string }, b: { firstSeenAt: string; id: string }) {
  if (a.firstSeenAt !== b.firstSeenAt) return a.firstSeenAt > b.firstSeenAt ? -1 : 1;
  return lexicalCompare(a.id, b.id);
}

/**
 * Roles Timley first discovered after `since`, newest discovery first. Only
 * discovery time counts: a corrected posting date never makes a role new.
 * The rolling `fresh` filter is ignored because the window replaces it.
 */
export function queryDiscoveredSince(
  filtersInput: FilterInput,
  options: {
    since?: string | null;
    days?: number;
    cursor?: string | null;
    limit?: number;
    now?: string | Date;
    snapshot?: DemoSnapshot;
  } = {},
): DiscoveryPage {
  const filters = { ...parseFilters(filtersInput), fresh: false };
  const filtersKey = serializeFilters(filters);
  const limit = normalizeLimit(options.limit ?? MAX_PAGE_SIZE);
  const now = canonicalTimestamp(options.now ?? new Date(), "now");
  const cursor = options.cursor ? decodeDiscoveryCursor(options.cursor) : null;
  if (cursor && cursor.filtersKey !== filtersKey) {
    throw new InvalidCursorError("The cursor does not belong to these filters");
  }
  const snapshot = options.snapshot ??
    resolveSnapshot(cursor?.asOf ?? getDemoSnapshotAt(now), now);
  const revision = getSnapshotRevision(snapshot);
  if (cursor && (cursor.asOf !== snapshot.asOf || cursor.revision !== revision)) {
    throw new InvalidCursorError("The jobs changed since this page was loaded");
  }
  const coveredThrough = snapshot.fallbackCapturedAt && snapshot.fallbackCapturedAt < snapshot.asOf
    ? snapshot.fallbackCapturedAt
    : snapshot.asOf;
  const floor = new Date(Date.parse(coveredThrough) - CATCH_UP_DAYS * DAY_MS).toISOString();
  let requested: string;
  if (cursor) requested = cursor.since;
  else if (options.since) requested = canonicalTimestamp(options.since, "since");
  else {
    const days = options.days ?? 1;
    if (!Number.isInteger(days) || days < 1 || days > CATCH_UP_DAYS) {
      throw new RangeError(`days must be an integer between 1 and ${CATCH_UP_DAYS}`);
    }
    requested = new Date(Date.parse(coveredThrough) - days * DAY_MS).toISOString();
  }
  const clamped = requested < floor;
  const since = clamped ? floor : requested > coveredThrough ? coveredThrough : requested;
  const latest = latestFoundAt(snapshot);
  const freshness: DiscoveryFreshness = snapshot.fallbackCapturedAt
    ? "fallback"
    : !latest || Date.parse(snapshot.asOf) - Date.parse(latest) > QUIET_FEED_HOURS * HOUR_MS
      ? "quiet"
      : "current";

  const matches = filterMatcher(filters, now);
  const matching = snapshot.jobs
    .filter((job) =>
      job.active &&
      job.firstSeenAt > since &&
      job.firstSeenAt <= coveredThrough &&
      isPubliclyEligible(job) &&
      matches(job),
    )
    .sort(compareDiscovery);
  const remaining = cursor
    ? matching.filter((job) => compareDiscovery(job, cursor) > 0)
    : matching;
  const pageJobs = remaining.slice(0, limit);
  const last = pageJobs.at(-1);
  return {
    items: pageJobs.map((job) => toListItem(job, now)),
    nextCursor: remaining.length > limit && last
      ? encodeDiscoveryCursor({
        asOf: snapshot.asOf, revision, since, filtersKey, firstSeenAt: last.firstSeenAt, id: last.id,
      })
      : null,
    total: matching.length,
    asOf: snapshot.asOf,
    coveredThrough,
    latestFoundAt: latest,
    freshness,
    since,
    clamped,
    filters,
  };
}

export type FeedStatsOptions = {
  asOf?: string | Date;
  now?: string | Date;
  snapshot?: DemoSnapshot;
};

export function getSourceHealth(options: FeedStatsOptions = {}): SourceHealth[] {
  const now = canonicalTimestamp(options.now ?? new Date(), "now");
  const snapshot = options.snapshot ?? resolveSnapshot(options.asOf, now);
  return SOURCE_CATALOG.map((source, index) => {
    const lastSuccessfulUpdateAt = snapshot.fallbackCapturedAt ??
      subtractMinutes(snapshot.asOf, index * 3);
    const healthy =
      Date.parse(now) - Date.parse(lastSuccessfulUpdateAt) <=
      (source.expectedCadenceHours + 6) * HOUR_MS;
    return {
      id: source.id,
      name: source.name,
      type: source.type,
      typeLabel: source.typeLabel,
      lastSuccessfulUpdateAt,
      healthy,
      isDemo: true,
    };
  });
}

export function getFeedStats(options: FeedStatsOptions = {}): FeedStats {
  const now = canonicalTimestamp(options.now ?? new Date(), "now");
  const nowDate = asDate(now, "now");
  const snapshot = options.snapshot ?? resolveSnapshot(options.asOf, now);
  const activeJobs = snapshot.jobs.filter((job) => job.active && isPubliclyEligible(job));
  const dayStart = utcDayStart(nowDate);
  const weekBoundary = nowDate.getTime() - 7 * DAY_MS;
  const sourceHealth = getSourceHealth({ asOf: snapshot.asOf, now, snapshot });

  return {
    activeJobs: activeJobs.length,
    addedToday: activeJobs.filter((job) => Date.parse(job.firstSeenAt) >= dayStart).length,
    addedThisWeek: activeJobs.filter(
      (job) => Date.parse(job.firstSeenAt) >= weekBoundary && Date.parse(job.firstSeenAt) <= nowDate.getTime(),
    ).length,
    newThisWeek: activeJobs.filter((job) => isNewThisWeek(job, now)).length,
    currentSources: SOURCE_CATALOG.length,
    healthySources: sourceHealth.filter((source) => source.healthy).length,
    totalSources: SOURCE_CATALOG.length,
    lastCompleteUpdateAt: snapshot.fallbackCapturedAt ?? snapshot.asOf,
    sourceHealth,
    catalogNotice: DEMO_SOURCE_CATALOG_NOTICE,
  };
}

export type GetJobOptions = {
  asOf?: string | Date;
  now?: string | Date;
  snapshot?: DemoSnapshot;
};

export function getJobById(
  id: string,
  options: GetJobOptions = {},
): JobListItem | null {
  const now = canonicalTimestamp(options.now ?? new Date(), "now");
  const snapshot = options.snapshot ?? resolveSnapshot(options.asOf, now);
  const direct = snapshot.jobs.find(
    (candidate) => candidate.id === id && candidate.active && isPubliclyEligible(candidate),
  );
  const legacyMatches = direct
    ? []
    : snapshot.jobs.filter(
        (candidate) =>
          candidate.active &&
          isPubliclyEligible(candidate) &&
          (candidate.legacyId === id || candidate.legacyIds?.includes(id)),
      );
  const job = direct ?? (legacyMatches.length === 1 ? legacyMatches[0] : null);
  return job ? toListItem(job, now) : null;
}

type NewestPostedKey = JobSortTuple & { firstSeenAt: string; possiblyClosed: boolean };

/**
 * Homepage order: newest date first. Sources often report a date without a time,
 * so many listings share a day; among those, the one Timley found most recently
 * comes first (not the company name, which made the section read A to Z).
 * Postings that may be closed only fill the list after every current one, so a
 * stale bundled snapshot still shows (tagged) cards instead of an empty section.
 */
function compareNewestPosted(a: NewestPostedKey, b: NewestPostedKey): number {
  if (a.possiblyClosed !== b.possiblyClosed) return Number(a.possiblyClosed) - Number(b.possiblyClosed);
  if (a.sortAt !== b.sortAt) return a.sortAt > b.sortAt ? -1 : 1;
  if (a.firstSeenAt !== b.firstSeenAt) return a.firstSeenAt > b.firstSeenAt ? -1 : 1;
  return compareSortTuples(a, b);
}

/** Related roles use the public snapshot, never a student's application history. */
export function relatedJobs(id: string, snapshot: DemoSnapshot, now = new Date().toISOString()) {
  const current = snapshot.jobs.find(job => job.id === id);
  if (!current) return [];
  const terms = titleTerms(current.title);
  const related = snapshot.jobs.flatMap(job => {
    if (!job.active || job.id === id || job.firstSeenAt > snapshot.asOf || job.roleLevel !== current.roleLevel ||
      job.applicationUrl === current.applicationUrl || !isPubliclyEligible(job) || isPossiblyClosed(job, now)) return [];
    const sameNiche = current.nicheIds?.some(niche => niche !== "all" && job.nicheIds?.includes(niche));
    const sameMajor = current.majorIds?.some(major => major !== "all" && job.majorIds?.includes(major));
    const sameCategory = job.category === current.category && !!job.category && !/^(other|unknown|general)$/i.test(job.category);
    if (!sameNiche && !sameMajor && !sameCategory) return [];
    const jobTerms = titleTerms(job.title);
    if (terms.length && jobTerms.length && !terms.some(term => jobTerms.includes(term))) return [];
    const score = (sameNiche ? 12 : 0) + (sameCategory ? 6 : 0) +
      (terms.length && jobTerms.length ? 4 : 0) + (job.location === current.location ? 3 : 0) +
      (job.workplace === current.workplace && job.workplace !== "Not confirmed" ? 1 : 0);
    return [{ job, score }];
  });
  related.sort((a, b) => b.score - a.score || b.job.firstSeenAt.localeCompare(a.job.firstSeenAt));
  const companies = new Set<string>();
  const result: JobListItem[] = [];
  for (const { job } of related) {
    if (companies.has(job.normalizedEmployer)) continue;
    companies.add(job.normalizedEmployer);
    result.push(toListItem(job, now));
    if (result.length === 3) break;
  }
  return result;
}

/** Homepage helper: supplied dates only, with their provenance kept explicit. */
export function getNewestPostedJobs(
  options: GetJobOptions & { limit?: number; todayOnly?: boolean } = {},
): JobListItem[] {
  const now = canonicalTimestamp(options.now ?? new Date(), "now");
  const snapshot = options.snapshot ?? resolveSnapshot(options.asOf, now);
  const dayStart = utcDayStart(asDate(now, "now"));
  const limit = normalizeLimit(options.limit ?? 6);
  const posted = snapshot.jobs.filter((job) => {
    if (!job.active || !isPubliclyEligible(job) || !job.employerPostedAt) return false;
    return !options.todayOnly || Date.parse(job.employerPostedAt) >= dayStart;
  });
  return sortJobsBy(posted, (job) => ({
    ...getJobSortTuple(job),
    firstSeenAt: job.firstSeenAt,
    possiblyClosed: isPossiblyClosed(job, now),
  }), compareNewestPosted)
    .slice(0, limit)
    .map((job) => toListItem(job, now));
}

/**
 * Homepage company rail, ranked by Timley's own recent discovery evidence.
 * Employer-supplied dates are deliberately not used for this ranking.
 */
export function getPopularCompanies(
  options: GetJobOptions & { limit?: number; recentDays?: number } = {},
): PopularCompany[] {
  const now = canonicalTimestamp(options.now ?? new Date(), "now");
  const snapshot = options.snapshot ?? resolveSnapshot(options.asOf, now);
  const limit = normalizeLimit(options.limit ?? 30);
  const recentDays = options.recentDays ?? 30;
  if (!Number.isInteger(recentDays) || recentDays < 1 || recentDays > 365) {
    throw new RangeError("recentDays must be an integer between 1 and 365");
  }
  const nowMs = Date.parse(now);
  const cutoff = nowMs - recentDays * DAY_MS;
  const companies = new Map<
    string,
    PopularCompany & { latestDiscoveryAt: number }
  >();

  for (const job of snapshot.jobs) {
    const discoveredAt = Date.parse(job.firstSeenAt);
    if (
      !job.active ||
      !isPubliclyEligible(job) ||
      !Number.isFinite(discoveredAt) ||
      discoveredAt < cutoff ||
      discoveredAt > nowMs
    ) {
      continue;
    }
    const key = normalizeEmployer(job.companyName);
    if (!key) continue;
    const current = companies.get(key);
    if (current) {
      current.recentPostings += 1;
      current.latestDiscoveryAt = Math.max(current.latestDiscoveryAt, discoveredAt);
      if (!current.domain && job.companyDomain) current.domain = job.companyDomain;
      continue;
    }
    companies.set(key, {
      name: job.companyName,
      domain: job.companyDomain,
      recentPostings: 1,
      latestDiscoveryAt: discoveredAt,
    });
  }

  return [...companies.values()]
    .sort((a, b) =>
      b.recentPostings - a.recentPostings ||
      b.latestDiscoveryAt - a.latestDiscoveryAt ||
      a.name.localeCompare(b.name, "en-US"),
    )
    .slice(0, limit)
    .map((company) => ({
      name: company.name,
      domain: company.domain,
      recentPostings: company.recentPostings,
    }));
}

/** URL segment for a company page: the normalized employer name, hyphenated. */
export function companySlug(name: string | null | undefined): string | null {
  const key = normalizeEmployer(name);
  return key ? key.replace(/ /g, "-") : null;
}

export type CompanyPageEntry = {
  slug: string;
  name: string;
  domain?: string;
  activeJobs: number;
  lastSeenAt?: string;
};

/**
 * Every employer with at least one public, active listing, for company pages
 * and the sitemap. Uses the same eligibility rules as the feed.
 */
export function getCompanyPages(options: GetJobOptions = {}): readonly CompanyPageEntry[] {
  return companyPages(options.snapshot ?? resolveSnapshot(options.asOf, options.now ?? new Date()));
}

const companyPages = oncePerSnapshot((snapshot): readonly CompanyPageEntry[] => {
  const companies = new Map<string, CompanyPageEntry>();
  for (const job of snapshot.jobs) {
    if (!job.active || !isPubliclyEligible(job)) continue;
    const slug = companySlug(job.companyName);
    if (!slug) continue;
    const seenAt = job.evidenceCheckedAt ?? job.lastSeenAt;
    const current = companies.get(slug);
    if (current) {
      current.activeJobs += 1;
      if (!current.domain && job.companyDomain) current.domain = job.companyDomain;
      if (seenAt && (!current.lastSeenAt || seenAt > current.lastSeenAt)) current.lastSeenAt = seenAt;
      continue;
    }
    companies.set(slug, {
      slug,
      name: job.companyName,
      domain: job.companyDomain,
      activeJobs: 1,
      lastSeenAt: seenAt,
    });
  }
  return [...companies.values()].sort((a, b) => a.slug.localeCompare(b.slug, "en-US"));
});

export type StatePageEntry = {
  slug: string;
  name: string;
  /** Two-letter postal code, which the location filter matches exactly. */
  code: string;
  activeJobs: number;
  lastSeenAt?: string;
};

function titleCaseStateName(name: string): string {
  return name.split(" ").map((word) => word === "of" ? word : word[0].toUpperCase() + word.slice(1)).join(" ");
}

/**
 * Every US state (and DC) with at least one public, active listing, for the
 * `/internships/in/<state>` pages and the sitemap. Matching uses the same
 * location filter as `/jobs?location=CO`, so the counts agree with the page.
 */
export function getStatePages(options: GetJobOptions = {}): readonly StatePageEntry[] {
  return statePages(options.snapshot ?? resolveSnapshot(options.asOf, options.now ?? new Date()));
}

const statePages = oncePerSnapshot((snapshot): readonly StatePageEntry[] => {
  const jobs = snapshot.jobs.filter((job) => job.active && isPubliclyEligible(job));
  const locations = new Map<string, ReturnType<typeof locationStateMatcher>>();
  for (const { location } of jobs) {
    if (!locations.has(location)) locations.set(location, locationStateMatcher(location));
  }
  const states: StatePageEntry[] = [];
  for (const [name, code] of US_STATE_ALIASES) {
    let activeJobs = 0;
    let lastSeenAt: string | undefined;
    for (const job of jobs) {
      if (!locations.get(job.location)!(code)) continue;
      activeJobs += 1;
      const seenAt = job.evidenceCheckedAt ?? job.lastSeenAt;
      if (seenAt && (!lastSeenAt || seenAt > lastSeenAt)) lastSeenAt = seenAt;
    }
    if (activeJobs > 0) {
      states.push({ slug: name.replace(/ /g, "-"), name: titleCaseStateName(name), code: code.toUpperCase(), activeJobs, lastSeenAt });
    }
  }
  return states.sort((a, b) => a.slug.localeCompare(b.slug, "en-US"));
});

export type CategoryPageEntry = {
  /** URL segment: the jobs-page specialization id, e.g. `software-engineering`. */
  slug: string;
  label: string;
  major: JobMajorFilter;
  niche: string;
  activeJobs: number;
  lastSeenAt?: string;
};

/**
 * Every jobs-page specialization (major + niche, e.g. Software Engineering or
 * Data / ML) with at least one public, active listing, for the
 * `/internships/category/<slug>` pages and the sitemap. Matching uses the same
 * major/niche filter as `/jobs`, so the counts agree with the page.
 */
export function getCategoryPages(options: GetJobOptions = {}): readonly CategoryPageEntry[] {
  return categoryPages(options.snapshot ?? resolveSnapshot(options.asOf, options.now ?? new Date()));
}

const categoryPages = oncePerSnapshot((snapshot): readonly CategoryPageEntry[] => {
  const jobs = snapshot.jobs.filter((job) => job.active && isPubliclyEligible(job));
  const categories: CategoryPageEntry[] = [];
  for (const major of JOB_MAJOR_OPTIONS) {
    if (major.id === "all") continue;
    for (const niche of major.niches) {
      if (niche.id === "all") continue;
      let activeJobs = 0;
      let lastSeenAt: string | undefined;
      for (const job of jobs) {
        if (!matchesMajor(job, major.id) || !matchesNiche(job, niche.id)) continue;
        activeJobs += 1;
        const seenAt = job.evidenceCheckedAt ?? job.lastSeenAt;
        if (seenAt && (!lastSeenAt || seenAt > lastSeenAt)) lastSeenAt = seenAt;
      }
      if (activeJobs > 0) {
        categories.push({ slug: niche.id, label: niche.label, major: major.id, niche: niche.id, activeJobs, lastSeenAt });
      }
    }
  }
  return categories.sort((a, b) => a.slug.localeCompare(b.slug, "en-US"));
});

/** The category page entry for a URL segment such as `data-ml`, or null when it has no active roles. */
export function findCategoryPage(slug: string, options: GetJobOptions = {}): CategoryPageEntry | null {
  if (!/^[a-z]+(?:-[a-z]+)*$/.test(slug) || slug.length > 40) return null;
  return getCategoryPages(options).find((category) => category.slug === slug) ?? null;
}

/** The state page entry for a URL segment such as `colorado`, or null when it has no active roles. */
export function findStatePage(slug: string, options: GetJobOptions = {}): StatePageEntry | null {
  if (!/^[a-z]+(?:-[a-z]+)*$/.test(slug) || slug.length > 40) return null;
  return getStatePages(options).find((state) => state.slug === slug) ?? null;
}

/** The company page entry for a URL segment, or null when it has no active roles. */
export function findCompanyPage(slug: string, options: GetJobOptions = {}): CompanyPageEntry | null {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 160) return null;
  return getCompanyPages(options).find((company) => company.slug === slug) ?? null;
}

/** Days covered by the `/internships/new` page. */
export const NEW_THIS_WEEK_DAYS = 7;
const NEW_THIS_WEEK_PER_DAY = 12;

export type NewThisWeekDay = {
  /** UTC calendar day Timley first saw these roles, `YYYY-MM-DD`. */
  date: string;
  /** e.g. `Sat, Nov 28`. */
  label: string;
  /** Every role found that day; `items` holds at most `perDay` of them. */
  total: number;
  items: JobListItem[];
};

export type NewThisWeek = {
  total: number;
  newestFirstSeenAt?: string;
  days: NewThisWeekDay[];
};

// Creating a formatter is slow, so wait until a page shows one.
let dayLabelFormat: Intl.DateTimeFormat | undefined;

function dayLabel(date: string): string {
  dayLabelFormat ??= new Intl.DateTimeFormat("en-US", {
    weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
  });
  return dayLabelFormat.format(new Date(`${date}T00:00:00.000Z`));
}

/**
 * Every public, active role Timley first saw in the last seven days, grouped by
 * the UTC day it was found, newest day and newest find first. Roles whose posting
 * date is 60+ days old (backfills Timley only just found) are left out, the same
 * rule as the "New in 24 h" filter.
 */
export function getNewThisWeek(options: GetJobOptions & { perDay?: number } = {}): NewThisWeek {
  const now = canonicalTimestamp(options.now ?? new Date(), "now");
  const snapshot = options.snapshot ?? resolveSnapshot(options.asOf, now);
  const nowMs = Date.parse(now);
  const boundary = nowMs - NEW_THIS_WEEK_DAYS * DAY_MS;
  const perDay = Math.max(1, Math.min(NEW_THIS_WEEK_PER_DAY, Math.floor(options.perDay ?? NEW_THIS_WEEK_PER_DAY)));
  const jobs = snapshot.jobs
    .filter((job) => {
      if (!job.active || !isPubliclyEligible(job) || isPossiblyClosed(job, now)) return false;
      const found = Date.parse(job.firstSeenAt);
      return Number.isFinite(found) && found > boundary && found <= nowMs;
    })
    .sort((a, b) =>
      a.firstSeenAt !== b.firstSeenAt
        ? (a.firstSeenAt > b.firstSeenAt ? -1 : 1)
        : lexicalCompare(a.id, b.id),
    );
  const days: NewThisWeekDay[] = [];
  for (const job of jobs) {
    const date = new Date(utcDayStart(new Date(job.firstSeenAt))).toISOString().slice(0, 10);
    let day = days.at(-1);
    if (!day || day.date !== date) {
      day = { date, label: dayLabel(date), total: 0, items: [] };
      days.push(day);
    }
    day.total += 1;
    if (day.items.length < perDay) day.items.push(toListItem(job, now));
  }
  return { total: jobs.length, newestFirstSeenAt: jobs[0]?.firstSeenAt, days };
}

/** Public terms only. Use the same visibility rules as the feed, with no extra reads. */
export const getSearchSuggestions = oncePerSnapshot((snapshot) => {
  type Entry = { name: string; count: number };
  const titles = new Map<string, Entry>();
  const companies = new Map<string, Entry>();
  const places = new Map<string, Entry>();
  function collect(entries: Map<string, Entry>, raw: string) {
    const name = raw.trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 58 || /\.\.\.|…|[<>@"]|https?:|^unknown$|^not (confirmed|specified|listed)$/i.test(name)) return;
    const key = name.toLowerCase();
    const entry = entries.get(key);
    if (entry) entry.count++;
    else entries.set(key, { name, count: 1 });
  }

  for (const job of snapshot.jobs) {
    if (!job.active || job.firstSeenAt > snapshot.asOf || !isPubliclyEligible(job)) continue;
    collect(companies, job.companyName);
    if (job.titleQuality !== "truncated" && !isTruncatedJobTitle(job.title)) {
      // Prefer reusable role names over titles ending in a cohort or a city.
      const title = job.title.split(/\s+[-–—|]\s+|\s+\(|,\s/)[0];
      if (title.length > 3 && !/^(?:20\d\d|intern(ship)?s?$|new grad$)|\b(remote|hybrid|on[- ]?site)\b/i.test(title)) {
        collect(titles, title);
      }
    }
    const location = job.location.trim();
    if (!/[;|/]|\d+ locations|^multiple|^remote|^united states$|^usa$|^various/i.test(location) &&
        location.split(",").length <= 2 && locationMatches(locationTerms(location), locationTextFor(job))) {
      collect(places, location);
    }
  }

  function popular(entries: Map<string, Entry>, limit: number) {
    return Array.from(entries.values()).sort((a,b) => b.count - a.count || a.name.localeCompare(b.name, "en"))
      .slice(0, limit).map(item => item.name);
  }
  return { titles: popular(titles, 550), companies: popular(companies, 650), places: popular(places, 350) };
});

/**
 * For empty searches only. Count near misses in the existing snapshot without
 * sorting or paging another feed. Keep source and visa requirements intact.
 */
export function broaderSearches(filters: JobFilters, snapshot: DemoSnapshot, now = new Date().toISOString()) {
  const rules: Array<[keyof JobFilters, string]> = [
    ["pay", "Any pay"], ["fresh", "Include earlier listings"], ["term", "Any term"], ["location", "Any location"],
    ["remote", "All work settings"], ["company", "Any company"], ["level", "Both role levels"],
    ["niche", "All specializations"], ["major", "All majors"], ["q", "Remove keywords"],
  ];
  const choices = rules.flatMap(([key, label]) => {
    if (filters[key] === DEFAULT_FILTERS[key]) return [];
    const next = { ...filters, [key]: DEFAULT_FILTERS[key] };
    if (key === "major") next.niche = "all";
    if (key === "pay") next.sort = "";
    // Clearing the entire search already has a dedicated action.
    const href = buildJobsUrl(next);
    return href === "/jobs" ? [] : [{ key, label, href, total: 0 }];
  });
  if (!choices.length) return [];

  const fixed = { ...DEFAULT_FILTERS, sponsorship: filters.sponsorship, unrestricted: filters.unrestricted, source: filters.source };
  const matchesFixed = filterMatcher(fixed, now);
  const checks = choices.map(({ key }) => filterMatcher({ ...DEFAULT_FILTERS, [key]: filters[key] }, now));
  for (const job of snapshot.jobs) {
    if (!job.active || job.firstSeenAt > snapshot.asOf || !isPubliclyEligible(job) || !matchesFixed(job)) continue;
    let missed = -1;
    for (let i = 0; i < checks.length; i++) {
      if (checks[i](job)) continue;
      if (missed !== -1 && !(choices[i].key === "major" && choices[missed].key === "niche")) {
        missed = -2;
        break;
      }
      missed = i;
    }
    if (missed < 0) continue;
    choices[missed].total++;
    if (choices[missed].key === "niche") {
      const major = choices.find(option => option.key === "major");
      if (major) major.total++;
    }
  }
  return choices.filter((c, index) => c.total > 0 && !(c.key === "major" &&
    choices[index - 1]?.key === "niche" && choices[index - 1].total === c.total))
    .slice(0, 3).map(({ label, href, total }) => ({ label, href, total }));
}
