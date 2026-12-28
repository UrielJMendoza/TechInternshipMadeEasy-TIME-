import {
  canonicalAtsHostname,
  classifyEarlyCareerEligibility,
  createDemoSnapshot,
  getDemoSnapshotAt,
  getJobById,
  InvalidCursorError,
  isTruncatedJobTitle,
  listedRestrictionFrom,
  normalizeEmployer,
  sanitizeEmployerPostedAt,
  sortJobsNewestFirst,
  strongestListedRestriction,
  type CanonicalJob,
  type DemoSnapshot,
  type SourceId,
} from "./index";
import {
  BUNDLED_FALLBACK_CAPTURED_AT,
  BUNDLED_FALLBACK_ROWS,
  getScheduledFeed,
} from "./fallback-data";
import {
  cleanCompany, cleanTitle, fieldsFromTitle, isStoreShift, parseLocation, withoutRepeatedPlace, workplaceInTitle,
} from "./listing-text";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/public-config";

const PAGE_SIZE = 1_000;
const SNAPSHOT_INTERVAL_MS = 5 * 60 * 1_000;
const MAX_CURSOR_AGE_MS = 10 * 60 * 1_000;
const REQUEST_TIMEOUT_MS = 15_000;
const FALLBACK_BASE_RETRY_MS = 60_000;
const FALLBACK_MAX_RETRY_MS = 30 * 60_000;
// Warm instances fetch only rows changed since their last sync. The overlap
// re-reads recent rows because Postgres stamps updated_at at transaction
// start, so a long import can commit rows older than the latest one seen.
const INCREMENTAL_OVERLAP_MS = 15 * 60_000;
// Periodically replace the incremental store with a complete read so any
// missed or physically deleted row cannot persist for long.
const FULL_RESYNC_INTERVAL_MS = 6 * 60 * 60_000;
// No single sync may transfer more rows than this. A cheap count probe runs
// first; above the budget the instance keeps serving what it has instead of
// downloading, so a stale bundle or an import burst cannot exhaust the
// Supabase egress quota. Fresh bundles keep normal deltas far below it.
export const MAX_ROWS_PER_SYNC = 2_500;
// Serving deferred data stays healthy while it is younger than this.
const MAX_DEFERRED_DATA_AGE_MS = 26 * 60 * 60_000;
// Listings older than this leave the public feed. The cutoff never moves
// past the bundle's own capture window, so an old bundle still shows its jobs.
export const RETENTION_DAYS = 90;
const MIN_VERIFIED_FEED_RATIO = 0.65;
// An employer receipt confirms displayed facts for this long after its check.
const EVIDENCE_MAX_AGE_MS = 14 * 86_400_000;
const SELECT_FIELDS = [
  "id",
  "title",
  "company",
  "category",
  "role_type",
  "primary_apply_url",
  "display_location",
  "location_type",
  "major_ids",
  "niche_ids",
  "posted_date",
  "first_seen_at",
  "last_seen_at",
  "last_checked_at",
  "updated_at",
  "is_active",
  "salary_raw",
  "sponsorship",
  "company_domain",
  "company_domain_confidence",
  "primary_source",
  "employer_evidence",
].join(",");

type LiveJobRow = Record<string, unknown>;

type JobsPage = {
  rows: LiveJobRow[];
  total: number | null;
};

export type PublicJobsFeedHealth = {
  status: "starting" | "healthy" | "degraded";
  mode: "uninitialized" | "live" | "deferred" | "verified-fallback";
  snapshotAt: string | null;
  fallbackCapturedAt: string | null;
  lastAttemptAt: string | null;
  lastSuccessAt: string | null;
  nextRetryAt: string | null;
  consecutiveFailures: number;
  baselineRows: number;
  deltaRows: number;
  mergedRows: number;
  mappedRows: number;
  canonicalJobs: number;
  activeJobs: number;
  invalidRows: number;
  duplicateDeltaIds: number;
  refreshDurationMs: number | null;
  /** Whether the last successful sync read every delta row or only changes. */
  lastSyncMode: "full" | "incremental" | null;
  /** Rows transferred by the last sync; a full read is the expensive path. */
  lastSyncFetchedRows: number;
  /** Sanitized code for the last failed refresh, such as `upstream_http_402`. */
  lastFailureCode: string | null;
  /** Changed rows waiting when a sync was deferred for exceeding the budget. */
  pendingRows: number | null;
  /** Rows hidden because the listing is older than the retention window. */
  expiredRows: number;
};

/**
 * Current delta rows (updated after the bundled snapshot) kept by this
 * instance so later refreshes transfer only what changed. Rows are admitted
 * through `admittedThrough`; older snapshots filter by first_seen_at locally.
 */
type DeltaRowStore = {
  rowsById: ReadonlyMap<string, LiveJobRow>;
  admittedThrough: string;
  /** When the last successful read began; the next one starts before it. */
  syncStartedAt: number;
  fullSyncedAt: number;
  baseline: Baseline;
};

type SnapshotBuildResult = {
  snapshot: DemoSnapshot;
  mappedRows: number;
  invalidRows: number;
};

// An export is immutable. A refresh captures one baseline before it starts
// so concurrent pagination requests cannot combine different snapshots.
type Baseline = { capturedAt: string; rows: readonly unknown[] };
let baseline: Baseline = { capturedAt: BUNDLED_FALLBACK_CAPTURED_AT, rows: BUNDLED_FALLBACK_ROWS };

let feedHealth: PublicJobsFeedHealth = {
  status: "starting",
  mode: "uninitialized",
  snapshotAt: null,
  fallbackCapturedAt: baseline.capturedAt,
  lastAttemptAt: null,
  lastSuccessAt: null,
  nextRetryAt: null,
  consecutiveFailures: 0,
  baselineRows: baseline.rows.length,
  deltaRows: 0,
  mergedRows: baseline.rows.length,
  mappedRows: 0,
  canonicalJobs: 0,
  activeJobs: 0,
  invalidRows: 0,
  duplicateDeltaIds: 0,
  refreshDurationMs: null,
  lastSyncMode: null,
  lastSyncFetchedRows: 0,
  lastFailureCode: null,
  pendingRows: null,
  expiredRows: 0,
};
let demoGuardLogged = false;
let deltaRowStore: DeltaRowStore | null = null;

let cachedSnapshot: DemoSnapshot | null = null;
let cacheExpiresAt = 0;
const snapshotHistory = new Map<string, { snapshot: DemoSnapshot; expiresAt: number }>();
const inFlightSnapshots = new Map<string, Promise<DemoSnapshot>>();

function isoNow(): string {
  return new Date().toISOString();
}

function feedLog(
  level: "info" | "warn",
  event: string,
  details: Record<string, string | number | boolean | null> = {},
) {
  if (process.env.NODE_ENV === "test" || process.env.TIMLEY_FEED_LOGS === "false") return;
  const payload = JSON.stringify({ service: "timley-jobs", event, ...details });
  if (level === "warn") console.warn(payload);
  else console.info(payload);
}

class DeferredSyncError extends Error {
  readonly pendingRows: number;

  constructor(pendingRows: number) {
    super("sync_budget_exceeded");
    this.pendingRows = pendingRows;
  }
}

function retentionCutoffMs(asOf: string): number {
  return Math.min(Date.parse(asOf), Date.parse(baseline.capturedAt)) - RETENTION_DAYS * 86_400_000;
}

/**
 * A listing stays public while both Timley's first observation and any
 * source posting date fall inside the retention window. Rows without a
 * usable first observation are left for the mapper to reject as invalid.
 */
function withinRetention(row: LiveJobRow, cutoffMs: number): boolean {
  const { firstSeenMs, postedMs } = rowDates(row);
  if (firstSeenMs === null) return true;
  if (firstSeenMs < cutoffMs) return false;
  const cutoffDay = Math.floor(cutoffMs / 86_400_000) * 86_400_000;
  return postedMs === null || postedMs >= cutoffDay;
}

type RowDates = { firstSeenMs: number | null; postedMs: number | null };

// Rows are never edited in place: a sync replaces a changed row with a new
// object. Work derived from a row can therefore be kept for as long as the row
// is, which lets a refresh redo only what changed. Rebuilding every listing
// every five minutes took about 30 times the CPU, on a plan that meters it.
const ROW_DATES = new WeakMap<LiveJobRow, RowDates>();

function rowDates(row: LiveJobRow): RowDates {
  const known = ROW_DATES.get(row);
  if (known) return known;
  const milliseconds = (value: unknown) => {
    const text = timestamp(value);
    return text === null ? null : Date.parse(text);
  };
  const dates = { firstSeenMs: milliseconds(row.first_seen_at), postedMs: milliseconds(row.posted_date) };
  ROW_DATES.set(row, dates);
  return dates;
}

function nextRetryDelayMs(failures: number): number {
  const exponent = Math.max(0, Math.min(failures - 1, 8));
  return Math.min(FALLBACK_BASE_RETRY_MS * 2 ** exponent, FALLBACK_MAX_RETRY_MS);
}

export function getPublicJobsFeedHealth(): PublicJobsFeedHealth {
  return { ...feedHealth };
}

function productionDemoJobsRequested(): boolean {
  const requested = process.env.TIMLEY_USE_DEMO_JOBS === "true";
  const production = process.env.VERCEL_ENV === "production";
  if (requested && production && !demoGuardLogged) {
    demoGuardLogged = true;
    feedLog("warn", "production_demo_flag_ignored");
  }
  return requested && !production;
}

function requiredText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // Most values are already plain, single-spaced ASCII.
  if (/^[!-~]+(?: [!-~]+)*$/.test(value)) return value;
  const normalized = value.normalize("NFKC").trim().replace(/\s+/g, " ");
  return normalized || null;
}

function optionalText(value: unknown): string | null {
  return requiredText(value);
}

// UTC timestamps as Postgres writes them, except dates that need a calendar
// check (the 31st and February 29th).
const PLAIN_UTC_TIMESTAMP = /^\d{4}-(?:(?:0[1-9]|1[0-2])-(?:0[1-9]|1\d|2[0-8])|(?:0[13-9]|1[0-2])-(?:29|30))T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{3}\d*(?:Z|\+00:00)$/;

function timestamp(value: unknown): string | null {
  if (typeof value === "string" && PLAIN_UTC_TIMESTAMP.test(value)) return `${value.slice(0, 23)}Z`;
  const text = optionalText(value);
  if (!text) return null;
  const candidate = /^\d{4}-\d{2}-\d{2}$/.test(text)
    ? `${text}T00:00:00.000Z`
    : text;
  const parsed = new Date(candidate);
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

function safeApplicationUrl(value: unknown): string | null {
  const text = optionalText(value);
  if (!text) return null;
  try {
    const url = new URL(text);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const hostname = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^\[|\]$/g, "");
    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname === "example.com" ||
      hostname === "example.org" ||
      hostname === "example.net" ||
      hostname.endsWith(".example.com") ||
      hostname.endsWith(".example.org") ||
      hostname.endsWith(".example.net") ||
      /^(?:10|127|169\.254|192\.168)\./.test(hostname) ||
      /^172\.(?:1[6-9]|2\d|3[01])\./.test(hostname) ||
      (hostname.includes(":") && (hostname === "::1" || /^f[cd]/.test(hostname)))
    ) {
      return null;
    }
    if (text.includes("#")) url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function companyDomain(row: LiveJobRow): string | undefined {
  const domain = optionalText(row.company_domain)?.toLowerCase();
  const confidence = Number(row.company_domain_confidence ?? 0);
  if (!domain || confidence < 0.8) return undefined;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(domain)) {
    return undefined;
  }
  return domain;
}

const STRING_ARRAYS = new Map<string, readonly string[]>();

function stringArray(value: unknown): readonly string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  if (value.some((item) => typeof item !== "string")) return undefined;
  // Listings share a small set of field combinations; keep one copy of each.
  const key = value.join("\u001f");
  const known = STRING_ARRAYS.get(key);
  if (known) return known;
  if (STRING_ARRAYS.size >= 5_000) STRING_ARRAYS.clear();
  const strings = Object.freeze([...new Set(value
    .map((item) => item.normalize("NFKC").trim())
    .filter(Boolean))]);
  STRING_ARRAYS.set(key, strings);
  return strings;
}

function sourceIdFor(row: LiveJobRow, host: string): SourceId {
  const source = optionalText(row.primary_source)?.toLowerCase() ?? "";
  if (host.includes("greenhouse.io")) return "greenhouse";
  if (host === "jobs.lever.co" || host.endsWith(".lever.co")) return "lever";
  if (host.includes("ashbyhq.com")) return "ashby";
  if (host.includes("myworkdayjobs.com")) return "workday";
  if (host.includes("smartrecruiters.com")) return "smartrecruiters";
  if (host.includes("icims.com")) return "icims";
  if (host.includes("jobvite.com")) return "jobvite";
  if (source.includes("github")) return "github-new-grad";
  return "simplify";
}

function rawSourceFor(row: LiveJobRow): string {
  return optionalText(row.primary_source)?.toLowerCase() ?? "";
}

function isOfficialConfiguredSource(source: string): boolean {
  return /^(?:gh|greenhouse|ashby|lever):/.test(source);
}

function sourceLabelFor(row: LiveJobRow, fallbackSourceId: SourceId): string {
  const source = rawSourceFor(row);
  if (/^(?:gh|greenhouse):/.test(source)) return "Greenhouse employer board";
  if (source.startsWith("ashby:")) return "Ashby employer board";
  if (source.startsWith("lever:")) return "Lever employer board";
  switch (source) {
    case "simplify":
      return "SimplifyJobs community list";
    case "speedyapply":
      return "SpeedyApply community list";
    case "zapplyjobs":
      return "ZApplyJobs community list";
    case "zshah101":
      return "zshah101 community list";
    case "vanshb03":
      return "Vansh internships community list";
    case "northwesternfintech":
      return "Northwestern Fintech community list";
    default:
      return fallbackSourceId === "github-new-grad"
        ? "GitHub community list"
        : "Community-discovered listing";
  }
}

/** The importer answers "onsite" whenever a source says nothing, so that is not a fact. */
function workplace(value: unknown): CanonicalJob["workplace"] {
  if (value === "remote") return "Remote";
  if (value === "hybrid") return "Hybrid";
  return "Not confirmed";
}

type Receipt = { evidence: Record<string, unknown>; checkedMs: number };

/** A well-formed employer receipt for the row's current link, whatever its age. */
function employerReceipt(row: LiveJobRow): Receipt | null {
  const value = row.employer_evidence;
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const evidence = value as Record<string, unknown>;
  if (evidence.status !== "verified" || !/^[a-f0-9]{64}$/.test(String(evidence.contentHash ?? ""))) return null;
  const checkedAt = timestamp(evidence.checkedAt);
  const sourceUrl = safeApplicationUrl(evidence.sourceUrl);
  if (!checkedAt || !sourceUrl) return null;
  const currentUrl = safeApplicationUrl(row.primary_apply_url);
  if (!currentUrl || (currentUrl !== sourceUrl &&
    canonicalApplicationKey(sourceUrl) !== canonicalApplicationKey(currentUrl))) return null;
  return { evidence, checkedMs: Date.parse(checkedAt) };
}

function categoryLabel(value: string): string {
  return value
    .split("-")
    .map((part) => part === "ml" ? "ML" : part.charAt(0).toUpperCase() + part.slice(1))
    .join(" / ");
}

function logoText(company: string): string {
  return company
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || company.slice(0, 2).toUpperCase();
}

/** A mapped row, with the span of times for which the mapping stays the same. */
type MappedRow = { job: CanonicalJob | null; asOf: TimeSpan; evidenceAsOf: TimeSpan };
type TimeSpan = { from: number; until: number };

/** The span around `at` (start inclusive, end exclusive) that crosses none of the boundaries. */
function steadySpan(at: number, boundaries: readonly (number | null)[]): TimeSpan {
  let from = -Infinity;
  let until = Infinity;
  for (const boundary of boundaries) {
    if (boundary === null) continue;
    if (boundary <= at) from = Math.max(from, boundary);
    else until = Math.min(until, boundary);
  }
  return { from, until };
}

const MAPPED_ROWS = new WeakMap<LiveJobRow, MappedRow>();

/**
 * Map a row, reusing the previous result while it still applies. Time changes
 * the result at only a few known moments: when the role was discovered, when it
 * was posted, and when its employer receipt starts and stops counting.
 */
function mapRow(row: LiveJobRow, asOf: string, at: number, evidenceAt: number): CanonicalJob | null {
  const known = MAPPED_ROWS.get(row);
  if (known && at >= known.asOf.from && at < known.asOf.until &&
    evidenceAt >= known.evidenceAsOf.from && evidenceAt < known.evidenceAsOf.until) return known.job;

  const receipt = employerReceipt(row);
  const current = receipt !== null && receipt.checkedMs <= evidenceAt &&
    evidenceAt - receipt.checkedMs <= EVIDENCE_MAX_AGE_MS;
  const evidence = current ? receipt.evidence : {};
  const evidencePostedAt = timestamp(evidence.postedAt);
  const dates = rowDates(row);
  MAPPED_ROWS.set(row, {
    job: rowToCanonicalJob(row, asOf, evidence),
    asOf: steadySpan(at, [
      dates.firstSeenMs, dates.postedMs, evidencePostedAt === null ? null : Date.parse(evidencePostedAt),
    ]),
    evidenceAsOf: steadySpan(evidenceAt, receipt === null
      ? [] : [receipt.checkedMs, receipt.checkedMs + EVIDENCE_MAX_AGE_MS + 1]),
  });
  return MAPPED_ROWS.get(row)!.job;
}

function rowToCanonicalJob(row: LiveJobRow, asOf: string, evidence: Record<string, unknown>): CanonicalJob | null {
  const id = requiredText(row.id);
  const suppliedTitle = requiredText(evidence.title) ?? requiredText(row.title);
  const suppliedCompany = requiredText(row.company);
  const suppliedLocation = requiredText(row.display_location);
  const suppliedCategory = requiredText(row.category);
  const applicationUrl = safeApplicationUrl(row.primary_apply_url);
  const firstSeenAt = timestamp(row.first_seen_at);
  const lastSeenAt = timestamp(row.last_seen_at) ?? firstSeenAt;
  const lastCheckedAt = timestamp(row.last_checked_at);
  const rawPostedAt = optionalText(evidence.postedAt) ?? optionalText(row.posted_date);
  const sanitizedEmployerPostedAt = sanitizeEmployerPostedAt(rawPostedAt, asOf);
  // These are all canonical UTC timestamps, which compare correctly as text.
  const employerPostedAt = sanitizedEmployerPostedAt &&
    sanitizedEmployerPostedAt <= asOf
    ? sanitizedEmployerPostedAt
    : null;
  const roleType = row.role_type;
  if (
    !id ||
    !suppliedTitle ||
    !suppliedCompany ||
    !suppliedLocation ||
    !suppliedCategory ||
    !applicationUrl ||
    !firstSeenAt ||
    !lastSeenAt ||
    (roleType !== "internship" && roleType !== "new_grad")
  ) {
    return null;
  }
  if (firstSeenAt > asOf || lastSeenAt < firstSeenAt) return null;

  const { hostname } = new URL(applicationUrl);
  const primarySourceId = sourceIdFor(row, hostname);
  const rawSource = rawSourceFor(row);
  const dateProvenance = employerPostedAt
    ? Boolean(evidence.postedAt) || isOfficialConfiguredSource(rawSource)
      ? "employer-verified" as const
      : "source-reported" as const
    : undefined;
  const companyName = cleanCompany(suppliedCompany);
  const normalizedEmployer = normalizeEmployer(companyName);
  if (!normalizedEmployer) return null;
  const place = parseLocation(suppliedLocation);
  const location = place.label;
  const title = withoutRepeatedPlace(cleanTitle(suppliedTitle), location);
  const { category, majorIds, nicheIds } = fieldsFromTitle(title, {
    category: suppliedCategory, majorIds: stringArray(row.major_ids), nicheIds: stringArray(row.niche_ids),
  });
  const roleLevel = roleType === "internship" ? "Internship" as const : "New grad" as const;

  const job: CanonicalJob = {
    id,
    dedupeKey: canonicalApplicationKey(applicationUrl),
    normalizedAtsHostname: canonicalAtsHostname(hostname),
    normalizedEmployer,
    normalizedRequisitionId: null,
    primarySourceId,
    contributingSourceIds: [primarySourceId],
    sourceRecordIds: [id],
    companyName,
    title,
    titleQuality: isTruncatedJobTitle(title) ? "truncated" : "complete",
    eligibilityStatus: isStoreShift(title) ? "quarantined"
      : evidence.eligibility === "quarantined" || evidence.eligibility === "accepted" || evidence.eligibility === "review"
        ? evidence.eligibility
        : classifyEarlyCareerEligibility(title, roleLevel),
    location,
    roleLevel,
    workplace: ["Remote", "Hybrid", "On-site"].includes(String(evidence.workplace))
      ? evidence.workplace as CanonicalJob["workplace"]
      : place.workplace ?? workplaceInTitle(title) ?? (/\bremote\b/i.test(suppliedLocation) ? "Not confirmed" : workplace(row.location_type)),
    category,
    majorIds,
    nicheIds,
    team: categoryLabel(category),
    summary: optionalText(evidence.summary) ?? undefined,
    compensation: optionalText(evidence.compensation) ?? optionalText(row.salary_raw) ?? undefined,
    sponsorship: evidence.sponsorship === "Confirmed" || evidence.sponsorship === "Not offered" ? evidence.sponsorship : undefined,
    // Community lists flag restrictions; employer-confirmed sponsorship overrides them.
    listedRestriction: evidence.sponsorship === "Confirmed" ? undefined : listedRestrictionFrom(row.sponsorship),
    evidenceUrl: optionalText(evidence.sourceUrl) ?? undefined,
    evidenceCheckedAt: optionalText(evidence.checkedAt) ?? undefined,
    deadline: optionalText(evidence.deadline) ?? undefined,
    degrees: stringArray(evidence.degrees),
    requirements: stringArray(evidence.requirements),
    logoText: logoText(companyName),
    logoTone: "ink",
    companyDomain: companyDomain(row),
    applicationUrl,
    employerPostedAt,
    dateProvenance,
    employerPostedPrecision: employerPostedAt
      ? /^\d{4}-\d{2}-\d{2}$/.test(rawPostedAt ?? "") ? "date" : "timestamp"
      : undefined,
    firstSeenAt,
    lastSeenAt,
    lastCheckedAt: lastCheckedAt ?? undefined,
    sourceLabels: [sourceLabelFor(row, primarySourceId)],
    active: row.is_active !== false,
  };
  // Public addresses come from the text as supplied, so tidying how a listing
  // reads never breaks a saved or shared link.
  const suppliedWorkplace = row.location_type === "onsite" || row.location_type === "on-site"
    ? /\bremote\b/i.test(suppliedLocation) ? "Not confirmed" : "On-site"
    : workplace(row.location_type);
  APPLICATION_IDENTITIES.set(job, identityOf(job, {
    companyName: suppliedCompany, title: suppliedTitle, location: suppliedLocation, roleLevel,
    workplace: ["Remote", "Hybrid", "On-site"].includes(String(evidence.workplace))
      ? evidence.workplace as CanonicalJob["workplace"] : suppliedWorkplace,
  }));
  return job;
}

const TRACKING_PARAMETERS = new Set([
  "gh_src",
  "lever-origin",
  "lever-source",
  "ref",
  "referrer",
  "referral",
  "source",
  "sourceid",
  "src",
  "trk",
  "trackingid",
]);
const SHARED_ATS_HOSTNAMES = new Set([
  "greenhouse.io", "lever.co", "ashbyhq.com", "smartrecruiters.com", "jobvite.com",
]);

function canonicalApplicationKey(value: string): string {
  const url = new URL(value);
  // Every URL setter re-parses the whole address, so change only what differs.
  if (value.includes("?")) {
    for (const key of [...url.searchParams.keys()]) {
      const normalizedKey = key.toLowerCase();
      if (normalizedKey.startsWith("utm_") || TRACKING_PARAMETERS.has(normalizedKey)) {
        url.searchParams.delete(key);
      }
    }
    url.searchParams.sort();
  }
  if (value.includes("#")) url.hash = "";
  let hostname = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  const atsHostname = canonicalAtsHostname(hostname);
  if (atsHostname && (SHARED_ATS_HOSTNAMES.has(atsHostname) ||
    atsHostname.endsWith(".myworkdayjobs.com") || atsHostname.endsWith(".icims.com"))) hostname = atsHostname;
  if (hostname !== url.hostname) url.hostname = hostname;
  let pathname = url.pathname;
  if (atsHostname === "lever.co" || atsHostname === "ashbyhq.com") {
    pathname = pathname.replace(/\/apply\/?$/i, "");
  }
  pathname = pathname.replace(/\/+$/, "") || "/";
  if (pathname !== url.pathname) url.pathname = pathname;
  return url.toString();
}

type VisibleText = Pick<CanonicalJob, "companyName" | "title" | "location" | "roleLevel" | "workplace">;

function legacyVisibleIdentity(job: VisibleText): string {
  const normalize = (value: string) => value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  return [
    normalize(job.companyName),
    normalize(job.title),
    normalize(job.location),
    job.roleLevel,
    job.workplace,
  ].join("\u001f");
}

type ProviderIdentity = {
  key: string;
  provider: "apple" | "ashby" | "bytedance" | "greenhouse" | "icims" | "oracle" | "workable" | "workday";
  /** Workday mirrors may add a numeric suffix on a different careers board. */
  mirrorEvidenceKey?: string;
};

function identityPart(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Extracts only provider-native identities with a tenant, board, or employer
 * scope. It deliberately returns null for generic URL segments: visually
 * similar listings are not proof that two requisitions are the same.
 */
export function providerIdentityFromUrl(
  value: string,
  companyName = "",
): ProviderIdentity | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  let segments: string[];
  try { segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch { return null; }
  const employer = identityPart(normalizeEmployer(companyName) ?? companyName);

  if (hostname === "jobs.ashbyhq.com") {
    const board = identityPart(segments[0] ?? "");
    const nativeId = segments.find((segment, index) =>
      index > 0 && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(segment)
    )?.toLowerCase();
    if (board && nativeId) {
      return { provider: "ashby", key: ["provider", "ashby", board, nativeId].join("\u001f") };
    }
  }

  if (/^(?:boards|job-boards|job-boards\.eu)\.greenhouse\.io$/.test(hostname)) {
    const jobsIndex = segments.findIndex((segment) => segment.toLowerCase() === "jobs");
    const board = identityPart(jobsIndex > 0 ? segments[jobsIndex - 1] : segments[0] ?? "");
    const nativeId = jobsIndex >= 0 && /^\d{5,}$/.test(segments[jobsIndex + 1] ?? "")
      ? segments[jobsIndex + 1]
      : url.searchParams.get("gh_jid")?.match(/^\d{5,}$/)?.[0];
    if (board && nativeId) {
      return { provider: "greenhouse", key: ["provider", "greenhouse", board, nativeId].join("\u001f") };
    }
  }

  const workdayTenant = hostname.match(/^([a-z0-9-]+)\.wd\d+\.myworkdayjobs\.com$/)?.[1];
  if (workdayTenant) {
    const tenant = identityPart(workdayTenant);
    const finalSegment = segments.at(-1) ?? "";
    const match = finalSegment.match(/^(.*)_([a-z]{1,5}\d{2}_\d{5,})(?:-(\d))?$/i)
      ?? finalSegment.match(/^(.*)_((?:[a-z]{1,5}-?\d{4,}(?:[-_]\d{2,})*|\d{6,}|\d{4}[-_]\d{4,}))(?:-(\d))?$/i);
    if (tenant && match) {
      const stem = identityPart(match[1]);
      const baseId = match[2].toLocaleUpperCase("en-US");
      const suffix = match[3];
      const key = [
        "provider",
        "workday",
        tenant,
        suffix ? `${baseId}-${suffix}` : baseId,
      ].join("\u001f");
      return {
        provider: "workday",
        key,
        mirrorEvidenceKey: stem
          ? ["workday-mirror", tenant, baseId, stem].join("\u001f")
          : undefined,
      };
    }
  }

  if (hostname.endsWith(".icims.com")) {
    const jobsIndex = segments.findIndex((segment) => segment.toLowerCase() === "jobs");
    const nativeId = jobsIndex >= 0 && /^\d{3,}$/.test(segments[jobsIndex + 1] ?? "")
      ? segments[jobsIndex + 1]
      : null;
    const tenant = identityPart(
      hostname.match(/^(?:careers?|jobs)-([a-z0-9-]+)\.icims\.com$/)?.[1] ?? employer,
    );
    if (tenant && nativeId) {
      return { provider: "icims", key: ["provider", "icims", tenant, nativeId].join("\u001f") };
    }
  }

  if (["jobs.bytedance.com", "lifeattiktok.com", "joinbytedance.com"].includes(hostname)) {
    const positionIndex = segments.findIndex((segment) => segment.toLowerCase() === "position");
    const nativeId = positionIndex >= 0 && /^\d{8,}$/.test(segments[positionIndex + 1] ?? "")
      ? segments[positionIndex + 1]
      : segments.find((segment) => /^\d{8,}$/.test(segment)) ?? null;
    if (nativeId) {
      return { provider: "bytedance", key: ["provider", "bytedance", nativeId].join("\u001f") };
    }
  }

  if (hostname === "apply.workable.com" || hostname === "jobs.workable.com") {
    const jobIndex = segments.findIndex((segment) => segment.toLowerCase() === "j");
    const viewIndex = segments.findIndex((segment) => segment.toLowerCase() === "view");
    const nativeId = jobIndex >= 0
      ? segments[jobIndex + 1]
      : viewIndex >= 0
        ? segments[viewIndex + 1]
        : null;
    const board = identityPart(jobIndex > 0 ? segments[0] : employer);
    if (board && nativeId && /^[a-z0-9_-]{6,}$/i.test(nativeId)) {
      return { provider: "workable", key: ["provider", "workable", board, nativeId.toLowerCase()].join("\u001f") };
    }
  }

  if (hostname === "jobs.apple.com") {
    const detailsIndex = segments.findIndex((segment) => segment.toLowerCase() === "details");
    const nativeId = detailsIndex >= 0
      ? segments[detailsIndex + 1]?.match(/^(\d{8,})/)?.[1] ?? null
      : null;
    if (nativeId) {
      return { provider: "apple", key: ["provider", "apple", nativeId].join("\u001f") };
    }
  }

  if (hostname.endsWith(".oraclecloud.com")) {
    const jobIndex = segments.findIndex((segment) => segment.toLowerCase() === "job");
    const nativeId = jobIndex >= 0 && /^[a-z0-9_-]{3,}$/i.test(segments[jobIndex + 1] ?? "")
      ? segments[jobIndex + 1]
      : null;
    const sitesIndex = segments.findIndex((segment) => segment.toLowerCase() === "sites");
    const tenant = identityPart(hostname.split(".")[0] ?? "");
    if (tenant && sitesIndex >= 0 && nativeId) {
      return { provider: "oracle", key: ["provider", "oracle", tenant, nativeId.toLowerCase()].join("\u001f") };
    }
  }

  return null;
}

type ApplicationIdentity = {
  application: string;
  provider: ProviderIdentity | null;
  /** The ID this listing had when IDs came from its visible text. Only old links need it. */
  legacyId: () => string;
  /** Employer, role and first place, for matching a list's redirect link to the real one. */
  listing: string;
  /** Whether the link belongs to a job list and only forwards to the employer. */
  redirect: boolean;
};

const APPLICATION_IDENTITIES = new WeakMap<CanonicalJob, ApplicationIdentity>();
const LIST_REDIRECT_HOSTS = new Set(["go.vansh.nyc", "simplify.jobs"]);

function identityOf(job: CanonicalJob, supplied: VisibleText): ApplicationIdentity {
  let legacyId: string | undefined;
  return {
    application: job.dedupeKey ?? canonicalApplicationKey(job.applicationUrl),
    provider: providerIdentityFromUrl(job.applicationUrl, supplied.companyName),
    legacyId: () => legacyId ??= stableJobId(legacyVisibleIdentity(supplied)),
    listing: [
      job.normalizedEmployer,
      job.title.toLowerCase().replace(/[^a-z0-9+#]+/g, " ").trim(),
      job.roleLevel,
      job.location.split("; ")[0].replace(/ \+\d+$/, "").toLowerCase(),
    ].join("\u001f"),
    redirect: LIST_REDIRECT_HOSTS.has(job.normalizedAtsHostname ?? ""),
  };
}

/** How a mapped job's link identifies it, worked out once per job. */
function applicationIdentity(job: CanonicalJob): ApplicationIdentity {
  let identity = APPLICATION_IDENTITIES.get(job);
  if (!identity) APPLICATION_IDENTITIES.set(job, identity = identityOf(job, job));
  return identity;
}

function stableIdentity(job: CanonicalJob): string {
  const { application, provider } = applicationIdentity(job);
  return provider?.key ?? application;
}

function priorWorkdayIdentity(job: CanonicalJob): string | null {
  if (!job.applicationUrl.includes(".myworkdayjobs.com")) return null;
  const url = new URL(job.applicationUrl);
  const atsHostname = canonicalAtsHostname(url.hostname);
  if (!atsHostname?.endsWith(".myworkdayjobs.com")) return null;
  const finalSegment = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
  const match = finalSegment.match(/_([a-z]{1,4}-?\d{5,})(?:-\d+)?$/i);
  if (!match) return null;
  return [
    job.normalizedEmployer || normalizeEmployer(job.companyName) || "",
    atsHostname,
    match[1].toLocaleUpperCase("en-US"),
  ].join("\u001f");
}

function stableJobId(identity: string): string {
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < identity.length; index += 1) {
    const code = identity.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
    second ^= second >>> 13;
  }
  return `job_${(first >>> 0).toString(16).padStart(8, "0")}${(second >>> 0).toString(16).padStart(8, "0")}`;
}

const MERGED_GROUPS = new WeakMap<CanonicalJob, { group: readonly CanonicalJob[]; merged: CanonicalJob }>();

/** Merge a group of duplicates, keeping the result while its members are unchanged. */
function mergedGroup(group: CanonicalJob[]): CanonicalJob {
  const known = MERGED_GROUPS.get(group[0]);
  if (known && known.group.length === group.length && known.group.every((job, index) => job === group[index])) {
    return known.merged;
  }
  const merged = mergeDuplicateJobs(group);
  MERGED_GROUPS.set(group[0], { group, merged });
  return merged;
}

function mergeDuplicateJobs(group: CanonicalJob[]): CanonicalJob {
  const ordered = sortJobsNewestFirst(group);
  const primary = ordered[0];
  const evidenceRecord = [...group].filter(job => job.evidenceCheckedAt)
    .sort((a,b) => (b.evidenceCheckedAt ?? "").localeCompare(a.evidenceCheckedAt ?? ""))[0];
  const titleRecord = [...group].sort((left, right) =>
    Number(!left.evidenceCheckedAt) - Number(!right.evidenceCheckedAt) ||
    Number(isTruncatedJobTitle(left.title)) - Number(isTruncatedJobTitle(right.title)) ||
    Number(left.dateProvenance !== "employer-verified") - Number(right.dateProvenance !== "employer-verified") ||
    right.title.length - left.title.length ||
    left.title.localeCompare(right.title)
  )[0];
  const employerDates = group
    .filter((job) => job.employerPostedAt)
    .sort((a, b) => {
      const provenanceOrder =
        Number(a.dateProvenance !== "employer-verified") -
        Number(b.dateProvenance !== "employer-verified");
      if (provenanceOrder !== 0) return provenanceOrder;
      const dateOrder = (a.employerPostedAt ?? "").localeCompare(b.employerPostedAt ?? "");
      if (dateOrder !== 0) return dateOrder;
      return Number(a.employerPostedPrecision !== "date") - Number(b.employerPostedPrecision !== "date");
    });
  const dated = employerDates[0];
  // Prefer the employer's own link, for the button and for the public address.
  const direct = ordered.filter((job) => !applicationIdentity(job).redirect);
  const linked = applicationIdentity(primary).redirect ? direct[0] ?? primary : primary;
  const publicIdentity = (direct.length ? direct : group)
    .map(stableIdentity)
    .sort()[0];
  return {
    ...primary,
    applicationUrl: linked.applicationUrl,
    dedupeKey: linked.dedupeKey,
    normalizedAtsHostname: linked.normalizedAtsHostname,
    primarySourceId: linked.primarySourceId,
    id: stableJobId(publicIdentity),
    title: titleRecord.title,
    sponsorship: evidenceRecord?.sponsorship,
    listedRestriction: evidenceRecord?.sponsorship === "Confirmed"
      ? undefined
      : strongestListedRestriction(group.map((job) => job.listedRestriction)),
    evidenceUrl: evidenceRecord?.evidenceUrl,
    evidenceCheckedAt: evidenceRecord?.evidenceCheckedAt,
    deadline: evidenceRecord?.deadline,
    degrees: evidenceRecord?.degrees,
    requirements: evidenceRecord?.requirements,
    summary: evidenceRecord?.summary,
    compensation: evidenceRecord?.compensation ?? group.find(job=>job.compensation)?.compensation,
    titleQuality: isTruncatedJobTitle(titleRecord.title) ? "truncated" : "complete",
    eligibilityStatus: evidenceRecord?.eligibilityStatus ?? classifyEarlyCareerEligibility(titleRecord.title, primary.roleLevel),
    get legacyId() { return applicationIdentity(primary).legacyId(); },
    legacyIds: [...new Set(group.flatMap((job) => {
      const workdayIdentity = priorWorkdayIdentity(job);
      return [
        stableJobId(applicationIdentity(job).application),
        // A listing joined through its redirect link brings its older address along.
        direct.length && direct.length < group.length ? applicationIdentity(job).legacyId() : null,
        workdayIdentity ? stableJobId(workdayIdentity) : null,
        ...(job.legacyIds ?? []),
      ];
    }).filter((id): id is string => Boolean(id)))].sort(),
    contributingSourceIds: [...new Set(group.flatMap((job) => job.contributingSourceIds))].sort(),
    sourceRecordIds: [...new Set(group.flatMap((job) => job.sourceRecordIds))].sort(),
    employerPostedAt: dated?.employerPostedAt ?? null,
    dateProvenance: dated?.dateProvenance,
    employerPostedPrecision: dated?.employerPostedPrecision,
    firstSeenAt: group.map((job) => job.firstSeenAt).sort()[0],
    lastSeenAt: group.map((job) => job.lastSeenAt).sort().at(-1)!,
    lastCheckedAt: group
      .flatMap((job) => job.lastCheckedAt ? [job.lastCheckedAt] : [])
      .sort()
      .at(-1),
    sourceLabels: [...new Set(group.flatMap((job) => job.sourceLabels ?? []))].sort(),
    active: group.some((job) => job.active),
  };
}

function deduplicateMappedJobs(mapped: CanonicalJob[]): CanonicalJob[] {
  const parents = mapped.map((_, index) => index);
  const ownerByIdentity = new Map<string, number>();
  const identitiesByIndex = mapped.map(applicationIdentity);
  const find = (index: number): number => {
    let root = index;
    while (parents[root] !== root) root = parents[root];
    while (parents[index] !== index) {
      const next = parents[index];
      parents[index] = root;
      index = next;
    }
    return root;
  };
  const union = (left: number, right: number) => {
    const leftRoot = find(left);
    const rightRoot = find(right);
    if (leftRoot !== rightRoot) parents[rightRoot] = leftRoot;
  };

  identitiesByIndex.forEach(({ application, provider }, index) => {
    const identities = [
      `application\u001f${application}`,
      provider?.key,
    ].filter((identity): identity is string => Boolean(identity));
    for (const identity of identities) {
      const owner = ownerByIdentity.get(identity);
      if (owner === undefined) ownerByIdentity.set(identity, index);
      else union(owner, index);
    }
  });

  // Workday sometimes exposes one requisition through multiple boards with a
  // terminal -N suffix. Collapse those variants only when their tenant,
  // validated base requisition, and pre-ID job slug all agree.
  const ownerByMirrorEvidence = new Map<string, number>();
  identitiesByIndex.forEach(({ provider }, index) => {
    if (!provider?.mirrorEvidenceKey) return;
    const owner = ownerByMirrorEvidence.get(provider.mirrorEvidenceKey);
    if (owner === undefined) ownerByMirrorEvidence.set(provider.mirrorEvidenceKey, index);
    else union(owner, index);
  });

  // A list's redirect link says nothing about the job behind it. Join it to the
  // employer's listing only when exactly one has the same employer, role, level
  // and place, so separate openings with the same title stay separate.
  const directByListing = new Map<string, Set<number>>();
  identitiesByIndex.forEach(({ listing, redirect }, index) => {
    if (redirect) return;
    const roots = directByListing.get(listing);
    if (roots) roots.add(find(index));
    else directByListing.set(listing, new Set([find(index)]));
  });
  identitiesByIndex.forEach(({ listing, redirect }, index) => {
    const roots = redirect ? directByListing.get(listing) : undefined;
    if (roots?.size === 1) union([...roots][0], index);
  });

  const groups = new Map<number, CanonicalJob[]>();
  mapped.forEach((job, index) => {
    const root = find(index);
    const group = groups.get(root);
    if (group) group.push(job);
    else groups.set(root, [job]);
  });
  return sortJobsNewestFirst([...groups.values()].map(mergedGroup));
}

function buildLiveSnapshotFromRows(
  rows: readonly unknown[],
  asOfInput: string | Date = new Date(),
  evidenceAsOf?: string,
): SnapshotBuildResult {
  const asOfDate = asOfInput instanceof Date ? new Date(asOfInput) : new Date(asOfInput);
  if (!Number.isFinite(asOfDate.getTime())) throw new TypeError("asOf must be a valid date");
  const asOf = asOfDate.toISOString();
  const mapped: CanonicalJob[] = [];
  const at = asOfDate.getTime();
  const evidenceAt = evidenceAsOf === undefined ? at : Date.parse(evidenceAsOf);
  let invalidRows = 0;
  for (const row of rows) {
    if (typeof row !== "object" || row === null) {
      invalidRows += 1;
      continue;
    }
    const job = mapRow(row as LiveJobRow, asOf, at, evidenceAt);
    if (job) mapped.push(job);
    else invalidRows += 1;
  }
  const jobs = deduplicateMappedJobs(sortJobsNewestFirst(mapped));

  return {
    snapshot: Object.freeze({
      asOf,
      rawRecords: Object.freeze([]),
      jobs: Object.freeze(jobs),
    }),
    mappedRows: mapped.length,
    invalidRows,
  };
}

/** Maps and deduplicates the public repository without trusting its JSON shape. */
export function createLiveSnapshotFromRows(
  rows: readonly unknown[],
  asOfInput: string | Date = new Date(),
): DemoSnapshot {
  return buildLiveSnapshotFromRows(rows, asOfInput).snapshot;
}

/** Creates an honestly labelled emergency copy from the last verified public feed export. */
export function createBundledFallbackSnapshot(asOfInput: string | Date): DemoSnapshot {
  const asOf = new Date(asOfInput).toISOString();
  const cutoffMs = retentionCutoffMs(asOf);
  const retained = baseline.rows.filter((row) =>
    typeof row !== "object" || row === null || withinRetention(row as LiveJobRow, cutoffMs)
  );
  const snapshot = createLiveSnapshotFromRows(retained, asOf);
  return Object.freeze({
    ...snapshot,
    fallbackCapturedAt: baseline.capturedAt,
  });
}

function parseTotal(contentRange: string | null): number | null {
  const match = contentRange?.match(/\/(\d+)$/);
  return match ? Number(match[1]) : null;
}

function deltaQueryUrl(select: string, snapshotAt: string, changedAfter: string): URL {
  const url = new URL("/rest/v1/jobs", SUPABASE_URL);
  url.searchParams.set("select", select);
  url.searchParams.append("updated_at", `gt.${changedAfter}`);
  // The repository stores current rows, not historical row versions. Filtering
  // their mutable updated_at by this bucket would hide recently refreshed jobs
  // and resurrect older bundled copies of jobs that just closed. Only discovery
  // controls admission to the bucket; current updates and tombstones stay visible.
  url.searchParams.set("first_seen_at", `lte.${snapshotAt}`);
  // Source and employer refreshes must not move rows between fetched pages.
  url.searchParams.set("order", "id.asc");
  return url;
}

/** Count pending rows without transferring them (one ID at most). */
async function countDeltaRows(snapshotAt: string, changedAfter: string): Promise<number> {
  const url = deltaQueryUrl("id", snapshotAt, changedAfter);
  url.searchParams.set("limit", "1");
  const response = await fetch(url, {
    cache: "no-store",
    headers: { Accept: "application/json", apikey: SUPABASE_PUBLISHABLE_KEY, Prefer: "count=exact" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`upstream_http_${response.status}`);
  const total = parseTotal(response.headers.get("content-range"));
  if (total === null) throw new Error("upstream_missing_count");
  return total;
}

async function fetchJobsDeltaPage(
  offset: number,
  snapshotAt: string,
  includeCount = false,
  changedAfter: string,
): Promise<JobsPage> {
  const url = deltaQueryUrl(SELECT_FIELDS, snapshotAt, changedAfter);
  url.searchParams.set("limit", String(PAGE_SIZE));
  url.searchParams.set("offset", String(offset));

  const response = await fetch(url, {
    cache: "no-store",
    headers: {
      Accept: "application/json",
      apikey: SUPABASE_PUBLISHABLE_KEY,
      ...(includeCount ? { Prefer: "count=exact" } : {}),
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`upstream_http_${response.status}`);
  }
  const payload: unknown = await response.json();
  if (!Array.isArray(payload)) throw new Error("upstream_invalid_json_shape");
  return {
    rows: payload.filter((row): row is LiveJobRow => typeof row === "object" && row !== null),
    total: includeCount ? parseTotal(response.headers.get("content-range")) : null,
  };
}

async function fetchAllDeltaRows(snapshotAt: string, changedAfter: string): Promise<LiveJobRow[]> {
  const first = await fetchJobsDeltaPage(0, snapshotAt, true, changedAfter);
  if (first.rows.length < PAGE_SIZE) {
    if (first.total !== null && first.rows.length !== first.total) {
      throw new Error("upstream_incomplete_delta");
    }
    return first.rows;
  }

  if (first.total !== null) {
    const offsets: number[] = [];
    for (let offset = PAGE_SIZE; offset < first.total; offset += PAGE_SIZE) {
      offsets.push(offset);
    }
    const remaining = await Promise.all(
      offsets.map((offset) => fetchJobsDeltaPage(offset, snapshotAt, false, changedAfter)),
    );
    const rows = [first.rows, ...remaining.map((page) => page.rows)].flat();
    if (rows.length !== first.total) throw new Error("upstream_incomplete_delta");
    return rows;
  }

  const rows = [...first.rows];
  for (let offset = PAGE_SIZE; ; offset += PAGE_SIZE) {
    const page = await fetchJobsDeltaPage(offset, snapshotAt, false, changedAfter);
    rows.push(...page.rows);
    if (page.rows.length < PAGE_SIZE) return rows;
  }
}

type DeltaSync = {
  store: DeltaRowStore;
  mode: "full" | "incremental";
  fetchedRows: number;
  duplicateIds: number;
};

function laterIso(left: string, right: string): string {
  return Date.parse(left) >= Date.parse(right) ? left : right;
}

/**
 * Bring this instance's delta rows up to date. A cold or expired store reads
 * every row changed since the bundle; a warm one reads only rows changed
 * since its previous read began (minus the overlap) and merges them by ID. The
 * caller commits the returned store only after the snapshot passes its
 * safety checks, so a rejected sync never becomes the next sync's baseline.
 */
async function syncDeltaRows(admitThrough: string): Promise<DeltaSync> {
  const now = Date.now();
  const newer = await getScheduledFeed(baseline.capturedAt);
  const selected = newer && newer.capturedAt > baseline.capturedAt ? newer : baseline;
  const previous = deltaRowStore?.baseline === selected ? deltaRowStore : null;
  const incremental = previous !== null && now - previous.fullSyncedAt < FULL_RESYNC_INTERVAL_MS;
  const admittedThrough = incremental ? laterIso(previous.admittedThrough, admitThrough) : admitThrough;
  // Anything changed after the previous read began carries a later
  // updated_at, less at most one transaction's duration. New discoveries up
  // to the new boundary are covered too: the previous boundary was at most
  // one snapshot interval before that read, well inside the overlap.
  const changedAfter = incremental
    ? laterIso(
        selected.capturedAt,
        new Date(previous.syncStartedAt - INCREMENTAL_OVERLAP_MS).toISOString(),
      )
    : selected.capturedAt;

  const pendingRows = await countDeltaRows(admittedThrough, changedAfter);
  if (pendingRows > MAX_ROWS_PER_SYNC) throw new DeferredSyncError(pendingRows);
  const fetched = await fetchAllDeltaRows(admittedThrough, changedAfter);
  const rowsById = new Map(incremental ? previous.rowsById : []);
  for (const row of fetched) {
    const id = requiredText(row.id);
    if (id) rowsById.set(id, row);
  }
  return {
    store: {
      rowsById,
      baseline: selected,
      admittedThrough,
      syncStartedAt: now,
      fullSyncedAt: incremental ? previous.fullSyncedAt : now,
    },
    mode: incremental ? "incremental" : "full",
    fetchedRows: fetched.length,
    duplicateIds: duplicateRowIds(fetched),
  };
}

/** Rows discovered by the snapshot boundary, matching the server-side filter. */
function rowsAdmittedBy(store: DeltaRowStore, snapshotAt: string): LiveJobRow[] {
  const boundary = Date.parse(snapshotAt);
  return [...store.rowsById.values()].filter((row) => {
    const { firstSeenMs } = rowDates(row);
    return firstSeenMs !== null && firstSeenMs <= boundary;
  });
}

function mergedVerifiedRows(deltaRows: readonly LiveJobRow[], base: Baseline): LiveJobRow[] {
  const rowsById = new Map<string, LiveJobRow>();
  for (const candidate of base.rows) {
    if (typeof candidate !== "object" || candidate === null) continue;
    const row = candidate as LiveJobRow;
    const id = requiredText(row.id);
    if (id) rowsById.set(id, row);
  }
  for (const row of deltaRows) {
    const id = requiredText(row.id);
    if (id) rowsById.set(id, row);
  }
  return [...rowsById.values()];
}

function duplicateRowIds(rows: readonly LiveJobRow[]): number {
  const seen = new Set<string>();
  let duplicates = 0;
  for (const row of rows) {
    const id = requiredText(row.id);
    if (!id) continue;
    if (seen.has(id)) duplicates += 1;
    else seen.add(id);
  }
  return duplicates;
}

function minimumVerifiedRowCount(): number {
  if (baseline.rows.length < 10) return baseline.rows.length;
  return Math.floor(baseline.rows.length * MIN_VERIFIED_FEED_RATIO);
}

async function refreshPublicJobsSnapshot(asOf?: string): Promise<DemoSnapshot> {
  const snapshotAt = asOf ?? new Date(
    Math.floor(Date.now() / SNAPSHOT_INTERVAL_MS) * SNAPSHOT_INTERVAL_MS,
  ).toISOString();
  const startedAt = Date.now();
  feedHealth = { ...feedHealth, lastAttemptAt: isoNow() };
  feedLog("info", "refresh_started", {
    snapshotAt,
    baselineRows: baseline.rows.length,
  });

  const sync = await syncDeltaRows(laterIso(snapshotAt, currentSnapshotBoundary()));
  const duplicateDeltaIds = sync.duplicateIds;
  const deltaRows = rowsAdmittedBy(sync.store, snapshotAt);
  feedHealth = {
    ...feedHealth,
    deltaRows: deltaRows.length,
    duplicateDeltaIds,
  };
  if (duplicateDeltaIds > 0) throw new Error("duplicate_delta_ids");
  const mergedRows = mergedVerifiedRows(deltaRows, sync.store.baseline);
  feedHealth = { ...feedHealth, mergedRows: mergedRows.length };
  if (mergedRows.length < minimumVerifiedRowCount()) throw new Error("catastrophic_feed_shrink");
  const cutoffMs = retentionCutoffMs(snapshotAt);
  const rows = mergedRows.filter((row) => withinRetention(row, cutoffMs));

  // Evidence belongs to the current rows just collected, even when the receipt
  // is newer than the discovery bucket. Actual future receipts remain invalid.
  const built = buildLiveSnapshotFromRows(rows, snapshotAt, new Date(Date.now()).toISOString());
  const maxInvalidRows = Math.max(3, Math.floor(rows.length * 0.02));
  if (built.invalidRows > maxInvalidRows) throw new Error("excess_invalid_rows");
  const activeJobs = built.snapshot.jobs.filter((job) => job.active).length;
  feedHealth = {
    ...feedHealth,
    mappedRows: built.mappedRows,
    canonicalJobs: built.snapshot.jobs.length,
    activeJobs,
    invalidRows: built.invalidRows,
  };
  const baselineCount = Math.max(baseline.rows.length, sync.store.baseline.rows.length);
  const minActiveJobs = baselineCount < 10
    ? Math.min(1, baselineCount)
    : Math.floor(baselineCount * 0.45);
  if (activeJobs < minActiveJobs) throw new Error("catastrophic_active_feed_shrink");

  const finishedAt = isoNow();
  // Commit only a validated export. A slower concurrent request must never
  // replace it with an older baseline or incompatible delta rows.
  if (sync.store.baseline.capturedAt >= baseline.capturedAt) {
    baseline = sync.store.baseline;
    deltaRowStore = sync.store;
  }
  feedHealth = {
    status: "healthy",
    mode: "live",
    snapshotAt,
    fallbackCapturedAt: null,
    lastAttemptAt: feedHealth.lastAttemptAt,
    lastSuccessAt: finishedAt,
    nextRetryAt: null,
    consecutiveFailures: 0,
    baselineRows: baseline.rows.length,
    deltaRows: deltaRows.length,
    mergedRows: mergedRows.length,
    mappedRows: built.mappedRows,
    canonicalJobs: built.snapshot.jobs.length,
    activeJobs,
    invalidRows: built.invalidRows,
    duplicateDeltaIds,
    refreshDurationMs: Date.now() - startedAt,
    lastSyncMode: sync.mode,
    lastSyncFetchedRows: sync.fetchedRows,
    lastFailureCode: null,
    pendingRows: null,
    expiredRows: mergedRows.length - rows.length,
  };
  feedLog("info", "refresh_succeeded", {
    snapshotAt,
    syncMode: sync.mode,
    fetchedRows: sync.fetchedRows,
    deltaRows: deltaRows.length,
    mergedRows: mergedRows.length,
    expiredRows: mergedRows.length - rows.length,
    canonicalJobs: built.snapshot.jobs.length,
    activeJobs,
    durationMs: feedHealth.refreshDurationMs,
  });
  return built.snapshot;
}

function currentSnapshotBoundary(): string {
  return new Date(
    Math.floor(Date.now() / SNAPSHOT_INTERVAL_MS) * SNAPSHOT_INTERVAL_MS,
  ).toISOString();
}

function rememberSnapshot(
  snapshot: DemoSnapshot,
  options: { latest: boolean; latestExpiresAt: number },
): DemoSnapshot {
  const rememberedAt = Date.now();
  snapshotHistory.set(snapshot.asOf, {
    snapshot,
    expiresAt: rememberedAt + MAX_CURSOR_AGE_MS + SNAPSHOT_INTERVAL_MS,
  });
  if (options.latest) {
    cachedSnapshot = snapshot;
    cacheExpiresAt = options.latestExpiresAt;
  }
  while (snapshotHistory.size > 8) {
    const oldestKey = snapshotHistory.keys().next().value;
    if (typeof oldestKey !== "string") break;
    snapshotHistory.delete(oldestKey);
  }
  return snapshot;
}

function unavailableSnapshot(
  snapshotAt: string,
  staleSnapshot: DemoSnapshot | null,
): DemoSnapshot {
  if (!staleSnapshot) return createBundledFallbackSnapshot(snapshotAt);
  return Object.freeze({
    ...staleSnapshot,
    asOf: snapshotAt,
    fallbackCapturedAt: staleSnapshot.fallbackCapturedAt ?? staleSnapshot.asOf,
  });
}

function safeFailureCode(error: unknown): string {
  if (
    error instanceof Error &&
    /^[a-z0-9_]{1,80}$/.test(error.message)
  ) {
    return error.message;
  }
  if (error instanceof DOMException && error.name === "TimeoutError") return "upstream_timeout";
  return "refresh_failed";
}

/**
 * Production reads Timley's existing public, RLS-protected job repository.
 * Tests opt into the deterministic fixture explicitly and never hit the network.
 */
export async function getPublicJobsSnapshot(asOf?: string): Promise<DemoSnapshot> {
  if (productionDemoJobsRequested()) {
    return createDemoSnapshot(asOf ?? getDemoSnapshotAt());
  }

  if (asOf) {
    const requestedAt = Date.parse(asOf);
    const currentBoundary = Math.floor(Date.now() / SNAPSHOT_INTERVAL_MS) * SNAPSHOT_INTERVAL_MS;
    const age = currentBoundary - requestedAt;
    if (
      !Number.isFinite(requestedAt) ||
      requestedAt % SNAPSHOT_INTERVAL_MS !== 0 ||
      age < 0 ||
      age > MAX_CURSOR_AGE_MS
    ) {
      throw new InvalidCursorError("The cursor does not belong to a current live snapshot");
    }
  }

  const now = Date.now();
  const historical = asOf ? snapshotHistory.get(asOf) : undefined;
  if (historical && now < historical.expiresAt) return historical.snapshot;
  if (!asOf && cachedSnapshot && now < cacheExpiresAt) return cachedSnapshot;

  const requestKey = asOf ?? "latest";
  const existingRequest = inFlightSnapshots.get(requestKey);
  if (existingRequest) return existingRequest;

  const staleSnapshot = historical?.snapshot ?? (!asOf ? cachedSnapshot : null);
  const snapshotAt = asOf ?? currentSnapshotBoundary();
  const request = refreshPublicJobsSnapshot(snapshotAt)
    .then((snapshot) => {
      const refreshedAt = Date.now();
      return rememberSnapshot(snapshot, {
        latest: !asOf,
        latestExpiresAt: (Math.floor(refreshedAt / SNAPSHOT_INTERVAL_MS) + 1) * SNAPSHOT_INTERVAL_MS,
      });
    })
    .catch((error: unknown) => {
      const fallback = unavailableSnapshot(snapshotAt, staleSnapshot);
      const failedAt = Date.now();
      const servedCapturedAt = fallback.fallbackCapturedAt ?? baseline.capturedAt;
      // Deferring an over-budget sync is expected during imports and is not
      // a failure: keep serving recent data and probe again next boundary.
      const deferred = error instanceof DeferredSyncError;
      const servedDataFresh = failedAt - Date.parse(servedCapturedAt) <= MAX_DEFERRED_DATA_AGE_MS;
      const failures = feedHealth.consecutiveFailures + (deferred ? 0 : 1);
      const retryDelayMs = deferred ? SNAPSHOT_INTERVAL_MS : nextRetryDelayMs(failures);
      feedHealth = {
        ...feedHealth,
        status: deferred && servedDataFresh ? "healthy" : "degraded",
        mode: deferred ? "deferred" : "verified-fallback",
        snapshotAt,
        fallbackCapturedAt: servedCapturedAt,
        nextRetryAt: new Date(failedAt + retryDelayMs).toISOString(),
        consecutiveFailures: failures,
        lastFailureCode: safeFailureCode(error),
        pendingRows: deferred ? error.pendingRows : null,
        canonicalJobs: fallback.jobs.length,
        activeJobs: fallback.jobs.filter((job) => job.active).length,
        refreshDurationMs: feedHealth.lastAttemptAt
          ? Math.max(0, failedAt - Date.parse(feedHealth.lastAttemptAt))
          : null,
      };
      feedLog("warn", deferred ? "refresh_deferred_over_budget" : "refresh_failed_using_verified_fallback", {
        snapshotAt,
        failureCode: safeFailureCode(error),
        pendingRows: deferred ? error.pendingRows : null,
        consecutiveFailures: failures,
        retryDelayMs,
        fallbackJobs: fallback.jobs.length,
      });
      return rememberSnapshot(fallback, {
        latest: !asOf,
        latestExpiresAt: failedAt + retryDelayMs,
      });
    })
    .finally(() => {
      inFlightSnapshots.delete(requestKey);
    });
  inFlightSnapshots.set(requestKey, request);
  return request;
}

export async function getPublicIngestHealth(): Promise<{healthy:boolean;sources:unknown[]}|null> {
  try {
    const response = await fetch(new URL("/rest/v1/rpc/public_ingest_health", SUPABASE_URL), {
      method:"POST",cache:"no-store",headers:{apikey:SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},
      body:"{}",signal:AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const result = await response.json();
    return typeof result?.healthy === "boolean" && Array.isArray(result.sources) ? result : null;
  } catch { return null; }
}

/** Durable aliases are consulted only when a saved or external ID leaves the current snapshot. */
export async function getPublicJobsByIds(ids: string[], snapshot: DemoSnapshot) {
  const result = new Map(ids.map(id => [id, getJobById(id, { snapshot })]));
  const missing = ids.filter(id => !result.get(id));
  if (!missing.length || missing.length > 100 || !missing.every(id => /^job_[a-f0-9]{16}$/.test(id))) return result;
  try {
    const response = await fetch(new URL("/rest/v1/rpc/resolve_public_job_ids", SUPABASE_URL), {
      method: "POST", cache: "no-store", headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_ids: missing }), signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return result;
    const aliases = await response.json() as { requested_id: string; job_ids: string[] }[];
    for (const alias of aliases) {
      if (!result.has(alias.requested_id) || !Array.isArray(alias.job_ids)) continue;
      const candidates = snapshot.jobs.filter(job => job.active && job.sourceRecordIds.some(id => alias.job_ids.includes(id)));
      if (candidates.length === 1) result.set(alias.requested_id, getJobById(candidates[0].id, { snapshot }));
    }
  } catch { /* A failed alias lookup must not hide current direct matches. */ }
  return result;
}
