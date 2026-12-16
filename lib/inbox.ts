// "New since my last check" inbox for saved searches. Pure functions only, so
// the node tests can load this file with type stripping: no imports, enums or
// parameter properties. Everything here stays in the visitor's browser.

export const INBOX_KEY = "timley:inbox:v1";
export const SEARCHES_KEY = "timley:searches:v1";
export const MAX_SEARCHES = 12;
export const START_CHOICES = [1, 3, 7] as const;
export const CATCH_UP_DAYS = 7;
/** Re-read this much before a checkpoint so rows that arrive late still surface. */
export const LATE_ARRIVAL_HOURS = 48;
export const MAX_PAGES_PER_SEARCH = 4;
export const MAX_PARALLEL_REQUESTS = 3;
const MAX_SEEN = 3000;
const MAX_DISMISSED = 200;
const HOUR_MS = 3_600_000;
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const ID = /^[A-Za-z0-9_-]{1,128}$/;

export const SEARCH_FIELDS = new Set([
  "q", "company", "location", "major", "niche", "level", "term", "pay", "sort", "fresh", "remote", "sponsorship", "unrestricted", "source",
]);

export type StartDays = (typeof START_CHOICES)[number];

export type Checkpoint = {
  /** Server time the last completed review covered. Never the device clock. */
  through: string;
  /** Lower bound that review loaded; a later overlap never reaches below it. */
  from: string;
  /** Bumped on every change so Undo cannot overwrite another tab's review. */
  rev: number;
};

export type DismissedEntry = { id: string; aliases: string[]; title: string; company: string };

export type InboxState = {
  v: 1;
  startDays: StartDays | null;
  searches: Record<string, Checkpoint>;
  /** [id, firstSeenAt] for roles already reviewed inside the late-arrival window. */
  seen: [string, string][];
  dismissed: DismissedEntry[];
};

export type InboxJob = {
  id: string;
  legacyIds?: readonly string[];
  company: string;
  title: string;
  firstSeenAt?: string;
  possiblyClosed?: boolean;
};

export type PageResponse<T extends InboxJob> = {
  items: T[];
  nextCursor: string | null;
  total: number;
  coveredThrough: string;
  latestFoundAt: string | null;
  freshness: "current" | "fallback" | "quiet";
  since: string;
  clamped: boolean;
};

export type FetchOutcome<T extends InboxJob> =
  | { kind: "ok"; page: PageResponse<T> }
  | { kind: "conflict" }
  | { kind: "error"; offline: boolean };

export type PageRequest = { since?: string; days?: number; cursor?: string };

export type SearchStatus = "complete" | "partial" | "failed" | "offline" | "canceled";

export type SearchResult<T extends InboxJob> = {
  query: string;
  status: SearchStatus;
  items: T[];
  total: number;
  pages: number;
  requested: PageRequest;
  coveredThrough?: string;
  latestFoundAt?: string | null;
  freshness?: PageResponse<T>["freshness"];
  since?: string;
  clamped?: boolean;
};

export function emptyInbox(): InboxState {
  return { v: 1, startDays: null, searches: {}, seen: [], dismissed: [] };
}

// ---------- Saved searches (existing key, unchanged format) ----------

export function decodeSearches(raw: string | null): string[] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(data)) return [];
    return data.slice(0, MAX_SEARCHES).filter((query): query is string => {
      if (typeof query !== "string" || !query || query.length > 4096) return false;
      const params = new URLSearchParams(query);
      return params.toString() === query && Array.from(params.keys()).every(field => SEARCH_FIELDS.has(field));
    });
  } catch { return []; }
}

const LABELS: Record<string, string> = {
  remote: "Remote", sponsorship: "Visa support", unrestricted: "Hide sponsorship limits", fresh: "New in 24 h",
};

export function searchLabel(query: string): string {
  const label = Array.from(new URLSearchParams(query), ([name, value]) => {
    if (name === "q" || name === "company" || name === "location") return value;
    if (name === "pay") {
      const [unit, floor] = value.split("-");
      return unit === "listed" ? "Pay listed" : floor
        ? "$" + Number(floor).toLocaleString("en-US") + "+/" + (unit === "hour" ? "hr" : "yr")
        : unit === "hour" ? "Hourly pay" : "Annual pay";
    }
    if (name === "sort") return "Highest pay first";
    return LABELS[name] ?? (value.charAt(0).toUpperCase() + value.slice(1)).replaceAll("-", " ");
  }).join(" · ");
  return label || "All jobs";
}

/** The inbox window replaces the rolling 24-hour filter, so `fresh` is dropped. */
export function inboxQuery(query: string): string {
  const params = new URLSearchParams(query);
  params.delete("fresh");
  return params.toString();
}

/** Saved searches that differ only by `fresh` share one inbox entry. */
export function inboxSearches(saved: readonly string[]): string[] {
  return [...new Set(saved.map(inboxQuery))];
}

// ---------- Storage parsing ----------

function validIso(value: unknown): value is string {
  return typeof value === "string" && ISO.test(value) && Number.isFinite(Date.parse(value));
}

function shortText(value: unknown, max = 300): string | null {
  return typeof value === "string" && value.length <= max ? value : null;
}

/** Accepts damaged storage: invalid parts are dropped and reported, never thrown. */
export function parseInbox(raw: string | null): { state: InboxState; corrupted: boolean } {
  if (raw === null) return { state: emptyInbox(), corrupted: false };
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return { state: emptyInbox(), corrupted: true }; }
  if (typeof data !== "object" || data === null || (data as { v?: unknown }).v !== 1) {
    return { state: emptyInbox(), corrupted: true };
  }
  const input = data as Record<string, unknown>;
  let corrupted = false;
  const state = emptyInbox();
  if (START_CHOICES.includes(input.startDays as StartDays)) state.startDays = input.startDays as StartDays;
  else if (input.startDays !== null && input.startDays !== undefined) corrupted = true;

  const searches = input.searches;
  if (typeof searches === "object" && searches !== null && !Array.isArray(searches)) {
    for (const [query, value] of Object.entries(searches).slice(0, MAX_SEARCHES * 2)) {
      const entry = value as Partial<Checkpoint> | null;
      if (query.length <= 4096 && entry && validIso(entry.through) && validIso(entry.from) &&
        entry.from <= entry.through && Number.isSafeInteger(entry.rev) && (entry.rev as number) > 0) {
        state.searches[query] = { through: entry.through, from: entry.from, rev: entry.rev as number };
      } else corrupted = true;
    }
  } else if (searches !== undefined) corrupted = true;

  if (Array.isArray(input.seen)) {
    for (const pair of input.seen.slice(-MAX_SEEN)) {
      if (Array.isArray(pair) && typeof pair[0] === "string" && ID.test(pair[0]) && validIso(pair[1])) {
        state.seen.push([pair[0], pair[1]]);
      } else corrupted = true;
    }
  } else if (input.seen !== undefined) corrupted = true;

  if (Array.isArray(input.dismissed)) {
    for (const item of input.dismissed.slice(-MAX_DISMISSED)) {
      const entry = item as Partial<DismissedEntry> | null;
      const title = shortText(entry?.title);
      const company = shortText(entry?.company);
      if (entry && typeof entry.id === "string" && ID.test(entry.id) && title !== null && company !== null &&
        Array.isArray(entry.aliases) && entry.aliases.every(alias => typeof alias === "string" && ID.test(alias))) {
        state.dismissed.push({ id: entry.id, aliases: entry.aliases.slice(0, 20), title, company });
      } else corrupted = true;
    }
  } else if (input.dismissed !== undefined) corrupted = true;
  return { state, corrupted };
}

// ---------- Requests ----------

function keysOf(job: InboxJob): string[] {
  return [job.id, ...(job.legacyIds ?? [])];
}

function minusHours(iso: string, hours: number): string {
  return new Date(Date.parse(iso) - hours * HOUR_MS).toISOString();
}

/** First visit: an explicit window. Later: since the checkpoint, minus the late-arrival overlap. */
export function requestFor(state: InboxState, query: string): PageRequest {
  const checkpoint = state.searches[query];
  if (!checkpoint) return { days: state.startDays ?? 1 };
  const overlap = minusHours(checkpoint.through, LATE_ARRIVAL_HOURS);
  return { since: overlap > checkpoint.from ? overlap : checkpoint.from };
}

/** True when the last review is older than the catch-up window, measured in server time. */
export function awayTooLong(state: InboxState, query: string, coveredThrough: string | undefined): boolean {
  const checkpoint = state.searches[query];
  return Boolean(checkpoint && coveredThrough &&
    Date.parse(coveredThrough) - Date.parse(checkpoint.through) > CATCH_UP_DAYS * 24 * HOUR_MS);
}

async function loadSearch<T extends InboxJob>(
  query: string,
  requested: PageRequest,
  fetchPage: (query: string, request: PageRequest, signal: AbortSignal) => Promise<FetchOutcome<T>>,
  signal: AbortSignal,
  maxPages: number,
): Promise<SearchResult<T>> {
  const result: SearchResult<T> = { query, status: "failed", items: [], total: 0, pages: 0, requested };
  let restarts = 0;
  let cursor: string | undefined;
  while (result.pages < maxPages + restarts) {
    if (signal.aborted) return { ...result, status: "canceled" };
    let outcome: FetchOutcome<T>;
    try {
      outcome = await fetchPage(query, cursor ? { cursor } : requested, signal);
    } catch {
      return { ...result, status: signal.aborted ? "canceled" : "failed" };
    }
    result.pages += 1;
    if (signal.aborted) return { ...result, status: "canceled" };
    if (outcome.kind === "conflict") {
      // The feed refreshed between pages. Start this search over once.
      if (restarts++ > 0) return { ...result, status: "failed" };
      cursor = undefined;
      result.items = [];
      continue;
    }
    if (outcome.kind === "error") return { ...result, status: outcome.offline ? "offline" : "failed" };
    const page = outcome.page;
    result.items = [...result.items, ...page.items];
    result.total = page.total;
    result.coveredThrough = page.coveredThrough;
    result.latestFoundAt = page.latestFoundAt;
    result.freshness = page.freshness;
    result.since = page.since;
    result.clamped = page.clamped;
    if (!page.nextCursor) return { ...result, status: "complete" };
    cursor = page.nextCursor;
  }
  return { ...result, status: "partial" };
}

/** Loads every search with bounded parallelism and a page cap per search. */
export async function loadInbox<T extends InboxJob>(
  queries: readonly string[],
  state: InboxState,
  fetchPage: (query: string, request: PageRequest, signal: AbortSignal) => Promise<FetchOutcome<T>>,
  signal: AbortSignal,
  options: { maxPages?: number; parallel?: number } = {},
): Promise<SearchResult<T>[]> {
  const maxPages = options.maxPages ?? MAX_PAGES_PER_SEARCH;
  const results: SearchResult<T>[] = new Array(queries.length);
  let next = 0;
  async function worker() {
    while (next < queries.length) {
      const index = next++;
      const query = queries[index];
      results[index] = await loadSearch(query, requestFor(state, query), fetchPage, signal, maxPages);
    }
  }
  const workers = Math.max(1, Math.min(options.parallel ?? MAX_PARALLEL_REQUESTS, queries.length));
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}

// ---------- Merging and ranking ----------

export type InboxItem<T extends InboxJob> = {
  job: T;
  /** Saved searches this role matches, in saved order. */
  queries: string[];
  /** Discovered before the last review but only arrived in the feed afterwards. */
  late: boolean;
};

export type MergeCounts = { tracked: number; dismissed: number; seen: number };

function discoveryOrder(a: InboxJob, b: InboxJob): number {
  const left = a.firstSeenAt ?? "";
  const right = b.firstSeenAt ?? "";
  if (left !== right) return left > right ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Combines every search's results: one entry per role even when IDs differ by
 * alias, minus roles already tracked, dismissed or reviewed.
 */
export function mergeInbox<T extends InboxJob>(
  results: readonly SearchResult<T>[],
  state: InboxState,
  tracked: ReadonlySet<string>,
): { items: InboxItem<T>[]; counts: MergeCounts } {
  const dismissed = new Set(state.dismissed.flatMap(entry => [entry.id, ...entry.aliases]));
  const seen = new Set(state.seen.map(([id]) => id));
  const counted = { tracked: new Set<string>(), dismissed: new Set<string>(), seen: new Set<string>() };
  const byKey = new Map<string, InboxItem<T>>();
  const items: InboxItem<T>[] = [];
  for (const result of results) {
    if (!result) continue;
    const checkpoint = state.searches[result.query];
    // Below the next request's lower bound counts as reviewed, even once pruned from `seen`.
    const floor = checkpoint ? requestFor(state, result.query).since : undefined;
    for (const job of result.items) {
      const keys = keysOf(job);
      if (floor && job.firstSeenAt && job.firstSeenAt <= floor) { counted.seen.add(job.id); continue; }
      if (keys.some(key => tracked.has(key))) { counted.tracked.add(job.id); continue; }
      if (keys.some(key => dismissed.has(key))) { counted.dismissed.add(job.id); continue; }
      if (keys.some(key => seen.has(key))) { counted.seen.add(job.id); continue; }
      const late = Boolean(checkpoint && job.firstSeenAt && job.firstSeenAt <= checkpoint.through);
      const existing = keys.map(key => byKey.get(key)).find(Boolean);
      if (existing) {
        if (!existing.queries.includes(result.query)) existing.queries.push(result.query);
        existing.late &&= late;
        for (const key of keys) byKey.set(key, existing);
        continue;
      }
      const item: InboxItem<T> = { job, queries: [result.query], late };
      items.push(item);
      for (const key of keys) byKey.set(key, item);
    }
  }
  items.sort((a, b) => discoveryOrder(a.job, b.job));
  return {
    items,
    counts: { tracked: counted.tracked.size, dismissed: counted.dismissed.size, seen: counted.seen.size },
  };
}

/** Three roles to open first: likely open, more matches, newest, different employers. */
export function topPicks<T extends InboxJob>(items: readonly InboxItem<T>[], limit = 3): InboxItem<T>[] {
  const ranked = [...items].sort((a, b) =>
    Number(Boolean(a.job.possiblyClosed)) - Number(Boolean(b.job.possiblyClosed)) ||
    b.queries.length - a.queries.length ||
    discoveryOrder(a.job, b.job));
  const companies = new Set<string>();
  const picks: InboxItem<T>[] = [];
  for (const item of ranked) {
    const company = item.job.company.trim().toLowerCase();
    if (companies.has(company)) continue;
    companies.add(company);
    picks.push(item);
    if (picks.length === limit) return picks;
  }
  for (const item of ranked) {
    if (picks.length === limit) break;
    if (!picks.includes(item)) picks.push(item);
  }
  return picks;
}

// ---------- State transitions ----------

export type ReviewBlock = { query: string; reason: SearchStatus | "stale" };
export type ReviewUndo = {
  entries: { query: string; before: Checkpoint | null; after: Checkpoint }[];
  addedSeen: string[];
  /** The reviewed list before this review pruned it, restored by Undo. */
  previousSeen: [string, string][];
};

/** Whether a completed load may move this search's checkpoint forward. */
export function reviewBlock<T extends InboxJob>(result: SearchResult<T>): ReviewBlock | null {
  if (result.status !== "complete" || !result.coveredThrough || !result.since) {
    return { query: result.query, reason: result.status === "complete" ? "failed" : result.status };
  }
  // A failed refresh serves an older copy; reviewing it could hide roles it lacks.
  if (result.freshness === "fallback") return { query: result.query, reason: "stale" };
  return null;
}

export function pruneInbox(state: InboxState, queries: readonly string[]): InboxState {
  const keep = new Set(queries);
  const searches: Record<string, Checkpoint> = {};
  for (const [query, checkpoint] of Object.entries(state.searches)) {
    if (keep.has(query)) searches[query] = checkpoint;
  }
  const floors = Object.values(searches).map(cp => minusHours(cp.through, LATE_ARRIVAL_HOURS));
  const floor = floors.length ? floors.sort()[0] : null;
  const seen = floor
    ? state.seen.filter(([, at]) => at >= floor).sort((a, b) => (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)).slice(-MAX_SEEN)
    : [];
  return { ...state, searches, seen, dismissed: state.dismissed.slice(-MAX_DISMISSED) };
}

/**
 * Moves every complete, current search's checkpoint to the time its data
 * covered. Searches that failed, stopped early or were served stale keep
 * their old checkpoint and are reported back.
 */
export function markReviewed<T extends InboxJob>(
  state: InboxState,
  results: readonly SearchResult<T>[],
  queries: readonly string[],
): { state: InboxState; blocked: ReviewBlock[]; undo: ReviewUndo } {
  const searches = { ...state.searches };
  const seenIds = new Set(state.seen.map(([id]) => id));
  const seen = [...state.seen];
  const blocked: ReviewBlock[] = [];
  const undo: ReviewUndo = { entries: [], addedSeen: [], previousSeen: state.seen };
  for (const result of results) {
    if (!result || !queries.includes(result.query)) continue;
    const block = reviewBlock(result);
    if (block) { blocked.push(block); continue; }
    const before = searches[result.query] ?? null;
    const covered = result.coveredThrough!;
    const after: Checkpoint = {
      through: before && before.through > covered ? before.through : covered,
      from: result.since!,
      rev: (before?.rev ?? 0) + 1,
    };
    searches[result.query] = after;
    undo.entries.push({ query: result.query, before, after });
    for (const job of result.items) {
      if (!job.firstSeenAt || !validIso(job.firstSeenAt)) continue;
      for (const key of keysOf(job)) {
        if (seenIds.has(key) || !ID.test(key)) continue;
        seenIds.add(key);
        seen.push([key, job.firstSeenAt]);
        undo.addedSeen.push(key);
      }
    }
  }
  return { state: pruneInbox({ ...state, searches, seen }, queries), blocked, undo };
}

/** Restores the previous checkpoints unless another tab has reviewed since. */
export function undoReviewed(state: InboxState, undo: ReviewUndo): InboxState {
  const searches = { ...state.searches };
  for (const entry of undo.entries) {
    if (searches[entry.query]?.rev !== entry.after.rev) continue;
    if (entry.before) searches[entry.query] = { ...entry.before, rev: entry.after.rev + 1 };
    else delete searches[entry.query];
  }
  const added = new Set(undo.addedSeen);
  const seen = state.seen.filter(([id]) => !added.has(id));
  const kept = new Set(seen.map(([id]) => id));
  for (const pair of undo.previousSeen) if (!kept.has(pair[0])) seen.push(pair);
  return { ...state, searches, seen };
}

export function dismissJob(state: InboxState, job: InboxJob): InboxState {
  const keys = keysOf(job);
  const dismissed = state.dismissed.filter(entry => !keys.includes(entry.id));
  dismissed.push({
    id: job.id,
    aliases: (job.legacyIds ?? []).filter(id => ID.test(id)).slice(0, 20),
    title: job.title.slice(0, 300),
    company: job.company.slice(0, 300),
  });
  return { ...state, dismissed: dismissed.slice(-MAX_DISMISSED) };
}

export function restoreJob(state: InboxState, id: string): InboxState {
  return { ...state, dismissed: state.dismissed.filter(entry => entry.id !== id && !entry.aliases.includes(id)) };
}
