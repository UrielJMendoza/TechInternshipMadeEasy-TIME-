import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

async function load(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  return import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source)).toString("base64")}`);
}

const domain = await load("../lib/jobs/index.ts");
const inbox = await load("../lib/inbox.ts");
const { deduplicateJobs, queryDiscoveredSince, InvalidCursorError, CATCH_UP_DAYS } = domain;
const {
  decodeSearches, emptyInbox, inboxSearches, loadInbox, markReviewed, mergeInbox, parseInbox, pruneInbox,
  requestFor, reviewBlock, topPicks, undoReviewed, dismissJob, restoreJob, awayTooLong, searchLabel,
  MAX_PAGES_PER_SEARCH, MAX_PARALLEL_REQUESTS, LATE_ARRIVAL_HOURS,
} = inbox;

const H = 3_600_000;
const iso = (ms) => new Date(ms).toISOString();
// Monday 09:00 UTC; the previous review was Friday 17:00 UTC.
const MONDAY = Date.parse("2026-12-14T09:00:00.000Z");
const FRIDAY = Date.parse("2026-12-11T17:00:00.000Z");

let serial = 0;
function role(overrides = {}) {
  serial += 1;
  const n = overrides.n ?? serial;
  return {
    sourceRecordId: `greenhouse:r${n}`,
    sourceId: "greenhouse",
    companyName: overrides.company ?? `Company ${n}`,
    canonicalEmployerId: (overrides.company ?? `company-${n}`).toLowerCase().replace(/\W+/g, "-"),
    title: overrides.title ?? "Software Engineer Intern",
    location: overrides.location ?? "Austin, TX",
    roleLevel: overrides.roleLevel ?? "Internship",
    workplace: overrides.workplace ?? "Remote",
    category: "Software",
    logoText: "C",
    logoTone: "blue",
    applicationUrl: `https://boards.greenhouse.io/c${n}/jobs/${n}`,
    atsHostname: "boards.greenhouse.io",
    requisitionId: `REQ-${n}`,
    employerPostedAt: overrides.employerPostedAt ?? null,
    firstSeenAt: overrides.firstSeenAt,
    lastSeenAt: overrides.lastSeenAt ?? overrides.firstSeenAt,
    active: overrides.active ?? true,
  };
}

function snapshot(records, asOf, extra = {}) {
  const jobs = deduplicateJobs(records, { now: asOf }).map((job, index) => ({
    ...job,
    ...(records[index].legacyIds ? { legacyIds: records[index].legacyIds } : {}),
  }));
  return { asOf, rawRecords: [], jobs, ...extra };
}

/** A fetcher backed by the real server query, counting requests and parallelism. */
function server(getSnapshot, { failOn, offline, conflictOnce, delay = 0 } = {}) {
  const stats = { requests: 0, inFlight: 0, maxInFlight: 0, conflicts: 0 };
  let conflicted = false;
  const fetchPage = async (query, request, signal) => {
    stats.requests += 1;
    stats.inFlight += 1;
    stats.maxInFlight = Math.max(stats.maxInFlight, stats.inFlight);
    try {
      await new Promise((resolve) => setTimeout(resolve, delay));
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (offline) return { kind: "error", offline: true };
      if (failOn?.(query, request)) return { kind: "error", offline: false };
      if (conflictOnce && request.cursor && !conflicted) {
        conflicted = true;
        stats.conflicts += 1;
        return { kind: "conflict" };
      }
      const page = queryDiscoveredSince(new URLSearchParams(query), {
        ...request, limit: 2, snapshot: getSnapshot(), now: getSnapshot().asOf,
      });
      return { kind: "ok", page };
    } catch (error) {
      if (error instanceof InvalidCursorError) return { kind: "conflict" };
      throw error;
    } finally {
      stats.inFlight -= 1;
    }
  };
  return { fetchPage, stats };
}

const signal = () => new AbortController().signal;

test("discovery query orders same-timestamp roles by ID and pages without gaps or repeats", () => {
  const at = iso(MONDAY - 2 * H);
  const records = [1, 2, 3, 4, 5].map((n) => role({ n: 100 + n, firstSeenAt: at }));
  const snap = snapshot(records, iso(MONDAY));
  const ids = [];
  let cursor;
  for (let i = 0; i < 5; i += 1) {
    const page = queryDiscoveredSince({}, { days: 1, limit: 2, cursor, snapshot: snap, now: snap.asOf });
    ids.push(...page.items.map((item) => item.id));
    cursor = page.nextCursor;
    if (!cursor) break;
  }
  assert.equal(ids.length, 5);
  assert.equal(new Set(ids).size, 5);
  assert.deepEqual(ids, [...ids].sort());
});

test("a corrected posting date alone never makes an old role new", () => {
  const oldRole = role({ n: 200, firstSeenAt: iso(MONDAY - 5 * 24 * H), employerPostedAt: iso(MONDAY - H) });
  const snap = snapshot([oldRole], iso(MONDAY));
  const page = queryDiscoveredSince({}, { since: iso(MONDAY - 24 * H), snapshot: snap, now: snap.asOf });
  assert.equal(page.items.length, 0);
});

test("expired listings and the rolling fresh filter do not leak into the inbox window", () => {
  const snap = snapshot([
    role({ n: 300, firstSeenAt: iso(MONDAY - 3 * H), active: false }),
    role({ n: 301, firstSeenAt: iso(MONDAY - 50 * H) }),
  ], iso(MONDAY));
  const page = queryDiscoveredSince({ fresh: "true" }, { days: 3, snapshot: snap, now: snap.asOf });
  assert.deepEqual(page.items.map((item) => item.company), ["Company 301"], "fresh would have hidden a 50 h old role");
});

test("catch-up is clamped to seven days and failed refreshes report the older coverage", () => {
  const snap = snapshot([role({ n: 400, firstSeenAt: iso(MONDAY - 10 * 24 * H) })], iso(MONDAY));
  const page = queryDiscoveredSince({}, { since: iso(MONDAY - 20 * 24 * H), snapshot: snap, now: snap.asOf });
  assert.equal(page.clamped, true);
  assert.equal(page.since, iso(MONDAY - CATCH_UP_DAYS * 24 * H));
  assert.equal(page.items.length, 0);
  assert.equal(page.freshness, "quiet", "no discovery in 48 h is flagged, not shown as a plain zero");

  const captured = iso(MONDAY - 30 * H);
  const fallback = snapshot([role({ n: 401, firstSeenAt: iso(MONDAY - 31 * H) })], iso(MONDAY), { fallbackCapturedAt: captured });
  const stale = queryDiscoveredSince({}, { days: 3, snapshot: fallback, now: fallback.asOf });
  assert.equal(stale.freshness, "fallback");
  assert.equal(stale.coveredThrough, captured);
  assert.equal(stale.since, iso(Date.parse(captured) - 3 * 24 * H));
});

test("discovery cursors are bound to their filters and snapshot", () => {
  const snap = snapshot([1, 2, 3].map((n) => role({ n: 500 + n, firstSeenAt: iso(MONDAY - n * H) })), iso(MONDAY));
  const first = queryDiscoveredSince({ remote: "true" }, { days: 1, limit: 1, snapshot: snap, now: snap.asOf });
  assert.ok(first.nextCursor);
  assert.throws(() => queryDiscoveredSince({}, { cursor: first.nextCursor, snapshot: snap, now: snap.asOf }), InvalidCursorError);
  const changed = snapshot([role({ n: 509, firstSeenAt: iso(MONDAY - H) })], iso(MONDAY + 5 * 60_000));
  assert.throws(() => queryDiscoveredSince({ remote: "true" }, { cursor: first.nextCursor, snapshot: changed, now: changed.asOf }), InvalidCursorError);
  assert.throws(() => queryDiscoveredSince({}, { cursor: "not-a-cursor", snapshot: snap }), InvalidCursorError);
});

test("saved searches keep their existing storage format and fresh duplicates share an entry", () => {
  const raw = JSON.stringify(["q=design&remote=true", "q=design&remote=true&fresh=true", "bad=1", 7, "level=internship"]);
  const saved = decodeSearches(raw);
  assert.deepEqual(saved, ["q=design&remote=true", "q=design&remote=true&fresh=true", "level=internship"]);
  assert.deepEqual(inboxSearches(saved), ["q=design&remote=true", "level=internship"]);
  assert.equal(searchLabel("q=design&remote=true"), "design · Remote");
  assert.deepEqual(decodeSearches("{not json"), []);
});

test("corrupted or hostile inbox storage is repaired without throwing", () => {
  for (const raw of ["{", "[]", "null", JSON.stringify({ v: 2 }), JSON.stringify({ v: 1, searches: [] })]) {
    const { state, corrupted } = parseInbox(raw);
    assert.equal(corrupted, true, raw);
    assert.deepEqual(state, emptyInbox());
  }
  const mixed = parseInbox(JSON.stringify({
    v: 1, startDays: 3,
    searches: {
      "q=a": { through: "2026-12-11T17:00:00.000Z", from: "2026-12-10T17:00:00.000Z", rev: 2 },
      "q=b": { through: "yesterday", from: "x", rev: 1 },
      "q=c": { through: "2026-12-11T17:00:00.000Z", from: "2026-12-12T17:00:00.000Z", rev: 1 },
    },
    seen: [["job_1", "2026-12-11T10:00:00.000Z"], ["<script>", "2026-12-11T10:00:00.000Z"]],
    dismissed: [{ id: "job_2", aliases: [], title: "T", company: "C" }, { id: "job_3" }],
  }));
  assert.equal(mixed.corrupted, true);
  assert.equal(mixed.state.startDays, 3);
  assert.deepEqual(Object.keys(mixed.state.searches), ["q=a"]);
  assert.deepEqual(mixed.state.seen, [["job_1", "2026-12-11T10:00:00.000Z"]]);
  assert.deepEqual(mixed.state.dismissed.map((entry) => entry.id), ["job_2"]);
  assert.deepEqual(parseInbox(null), { state: emptyInbox(), corrupted: false });
});

test("first visit uses the explicit starting point; later visits overlap the checkpoint", () => {
  const state = { ...emptyInbox(), startDays: 7 };
  assert.deepEqual(requestFor(state, "q=a"), { days: 7 });
  assert.deepEqual(requestFor(emptyInbox(), "q=a"), { days: 1 });
  const reviewed = {
    ...state,
    searches: { "q=a": { through: iso(FRIDAY), from: iso(FRIDAY - 24 * H), rev: 1 } },
  };
  // The overlap never reaches below what the last review actually loaded.
  assert.deepEqual(requestFor(reviewed, "q=a"), { since: iso(FRIDAY - 24 * H) });
  reviewed.searches["q=a"].from = iso(FRIDAY - 7 * 24 * H);
  assert.deepEqual(requestFor(reviewed, "q=a"), { since: iso(FRIDAY - LATE_ARRIVAL_HOURS * H) });
});

test("network requests stay bounded with 0, 1 and 12 searches", async () => {
  const many = Array.from({ length: 30 }, (_, i) => role({ n: 600 + i, firstSeenAt: iso(MONDAY - (i + 1) * H) }));
  const snap = snapshot(many, iso(MONDAY));
  const state = { ...emptyInbox(), startDays: 3 };

  const none = server(() => snap);
  assert.deepEqual(await loadInbox([], state, none.fetchPage, signal()), []);
  assert.equal(none.stats.requests, 0);

  const one = server(() => snap);
  const [single] = await loadInbox(["remote=true"], state, one.fetchPage, signal());
  assert.equal(single.status, "partial", "30 matches at 2 per page exceed the page cap");
  assert.equal(one.stats.requests, MAX_PAGES_PER_SEARCH);
  assert.equal(reviewBlock(single).reason, "partial");

  const queries = Array.from({ length: 12 }, (_, i) => `q=company+${600 + i}`);
  const twelve = server(() => snap, { delay: 2 });
  const results = await loadInbox(queries, state, twelve.fetchPage, signal());
  assert.equal(results.length, 12);
  assert.ok(results.every((result) => result.status === "complete"));
  assert.ok(twelve.stats.requests <= 12 * MAX_PAGES_PER_SEARCH);
  assert.ok(twelve.stats.maxInFlight <= MAX_PARALLEL_REQUESTS, `parallel ${twelve.stats.maxInFlight}`);
});

test("a canceled second page, offline or failed response never advances the checkpoint", async () => {
  const snap = snapshot([1, 2, 3, 4].map((n) => role({ n: 700 + n, firstSeenAt: iso(MONDAY - n * H) })), iso(MONDAY));
  const state = { ...emptyInbox(), startDays: 1 };
  const controller = new AbortController();
  const slow = server(() => snap, { delay: 5 });
  const wrapped = async (query, request, abortSignal) => {
    if (request.cursor) controller.abort();
    return slow.fetchPage(query, request, abortSignal);
  };
  const [canceled] = await loadInbox(["remote=true"], state, wrapped, controller.signal);
  assert.equal(canceled.status, "canceled");
  assert.equal(canceled.items.length, 2, "first page arrived before the cancel");

  const [offline] = await loadInbox(["remote=true"], state, server(() => snap, { offline: true }).fetchPage, signal());
  assert.equal(offline.status, "offline");
  const [failed] = await loadInbox(["remote=true"], state, server(() => snap, { failOn: (_, r) => Boolean(r.cursor) }).fetchPage, signal());
  assert.equal(failed.status, "failed");

  const reviewed = markReviewed(state, [canceled, offline, failed], ["remote=true"]);
  assert.deepEqual(reviewed.state.searches, {});
  assert.deepEqual(reviewed.blocked.map((block) => block.reason), ["canceled", "offline", "failed"]);
  assert.equal(reviewed.undo.entries.length, 0);
});

test("a feed refresh between pages restarts that search once instead of mixing snapshots", async () => {
  const snap = snapshot([1, 2, 3].map((n) => role({ n: 800 + n, firstSeenAt: iso(MONDAY - n * H) })), iso(MONDAY));
  const backend = server(() => snap, { conflictOnce: true });
  const [result] = await loadInbox(["remote=true"], { ...emptyInbox(), startDays: 1 }, backend.fetchPage, signal());
  assert.equal(result.status, "complete");
  assert.equal(backend.stats.conflicts, 1);
  assert.equal(result.items.length, 3);
  assert.equal(new Set(result.items.map((item) => item.id)).size, 3);
});

test("stale fallback data shows results but keeps the review checkpoint", async () => {
  const snap = snapshot([role({ n: 900, firstSeenAt: iso(MONDAY - 40 * H) })], iso(MONDAY), { fallbackCapturedAt: iso(MONDAY - 30 * H) });
  const [result] = await loadInbox(["remote=true"], { ...emptyInbox(), startDays: 3 }, server(() => snap).fetchPage, signal());
  assert.equal(result.status, "complete");
  assert.equal(result.freshness, "fallback");
  assert.equal(result.items.length, 1);
  const reviewed = markReviewed({ ...emptyInbox(), startDays: 3 }, [result], ["remote=true"]);
  assert.deepEqual(reviewed.blocked, [{ query: "remote=true", reason: "stale" }]);
  assert.deepEqual(reviewed.state.searches, {});
});

test("duplicates across searches and ID aliases merge into one explained entry", () => {
  const shared = { id: "job_aaaaaaaaaaaaaaaa", company: "Acme", title: "SWE Intern", firstSeenAt: iso(MONDAY - H) };
  const alias = { id: "job_bbbbbbbbbbbbbbbb", legacyIds: ["job_aaaaaaaaaaaaaaaa"], company: "Acme", title: "SWE Intern", firstSeenAt: iso(MONDAY - H) };
  const tracked = { id: "job_cccccccccccccccc", company: "Beta", title: "Data Intern", firstSeenAt: iso(MONDAY - 2 * H) };
  const trackedByAlias = { id: "job_dddddddddddddddd", legacyIds: ["job_old0000000000000"], company: "Gamma", title: "PM Intern", firstSeenAt: iso(MONDAY - 3 * H) };
  const dismissedViaAlias = { id: "job_eeeeeeeeeeeeeeee", legacyIds: ["job_dismissed000000"], company: "Delta", title: "ML Intern", firstSeenAt: iso(MONDAY - 4 * H) };
  const results = [
    { query: "q=swe", status: "complete", items: [shared, tracked, trackedByAlias], total: 3, pages: 1, requested: {} },
    { query: "remote=true", status: "complete", items: [alias, dismissedViaAlias], total: 2, pages: 1, requested: {} },
  ];
  const state = dismissJob(emptyInbox(), { id: "job_dismissed000000", company: "Delta", title: "ML Intern" });
  const merged = mergeInbox(results, state, new Set(["job_cccccccccccccccc", "job_old0000000000000"]));
  assert.equal(merged.items.length, 1);
  assert.deepEqual(merged.items[0].queries, ["q=swe", "remote=true"]);
  assert.deepEqual(merged.counts, { tracked: 2, dismissed: 1, seen: 0 });

  const restored = restoreJob(state, "job_dismissed000000");
  assert.equal(mergeInbox(results, restored, new Set()).items.length, 4, "restored roles return");
});

test("top three prefer open roles, more matches, newest and different employers", () => {
  const item = (id, company, hoursAgo, queries = ["q=a"], possiblyClosed = false) => ({
    job: { id, company, title: "Intern", firstSeenAt: iso(MONDAY - hoursAgo * H), possiblyClosed }, queries, late: false,
  });
  const picks = topPicks([
    item("job_1", "Acme", 1), item("job_2", "Acme", 2), item("job_3", "Beta", 5, ["q=a", "q=b"]),
    item("job_4", "Gamma", 0.5, ["q=a"], true), item("job_5", "Delta", 9),
  ]);
  assert.deepEqual(picks.map((pick) => pick.job.id), ["job_3", "job_1", "job_5"]);
  const sameEmployer = topPicks([item("job_1", "Acme", 1), item("job_2", "acme ", 2)]);
  assert.equal(sameEmployer.length, 2, "falls back to repeat employers when options are limited");
});

test("weekend gap: Friday review, Monday check shows the weekend plus late arrivals only", async () => {
  const query = "remote=true";
  const fridayRoles = [role({ n: 1001, firstSeenAt: iso(FRIDAY - 3 * H) }), role({ n: 1002, firstSeenAt: iso(FRIDAY - 3 * H) })];
  let current = snapshot(fridayRoles, iso(FRIDAY));
  const backend = server(() => current);
  let state = { ...emptyInbox(), startDays: 1 };

  const [friday] = await loadInbox([query], state, backend.fetchPage, signal());
  assert.equal(mergeInbox([friday], state, new Set()).items.length, 2);
  state = markReviewed(state, [friday], [query]).state;
  assert.equal(state.searches[query].through, iso(FRIDAY));

  // Over the weekend: Saturday and Sunday roles, a Friday role that only reached
  // the feed later, and a date correction on an already reviewed role.
  const corrected = { ...fridayRoles[0], employerPostedAt: iso(MONDAY - 2 * H) };
  current = snapshot([
    corrected, fridayRoles[1],
    role({ n: 1003, firstSeenAt: iso(FRIDAY + 20 * H), company: "Saturday Co" }),
    role({ n: 1004, firstSeenAt: iso(FRIDAY + 44 * H), company: "Sunday Co" }),
    role({ n: 1005, firstSeenAt: iso(FRIDAY - 1 * H), company: "Late Co" }),
    role({ n: 1006, firstSeenAt: iso(FRIDAY + 50 * H), company: "Gone Co", active: false }),
  ], iso(MONDAY));
  assert.equal(awayTooLong(state, query, iso(MONDAY)), false);
  const [monday] = await loadInbox([query], state, backend.fetchPage, signal());
  const merged = mergeInbox([monday], state, new Set());
  assert.deepEqual(merged.items.map((item) => item.job.company), ["Sunday Co", "Saturday Co", "Late Co"]);
  assert.deepEqual(merged.items.map((item) => item.late), [false, false, true]);
  assert.equal(merged.counts.seen, 2, "reviewed Friday roles stay hidden even after a date correction");

  // Mark reviewed, then undo: the roles come back. Another tab's later review wins over undo.
  const reviewed = markReviewed(state, [monday], [query]);
  assert.equal(mergeInbox([monday], reviewed.state, new Set()).items.length, 0);
  const undone = undoReviewed(reviewed.state, reviewed.undo);
  assert.equal(undone.searches[query].through, iso(FRIDAY));
  assert.equal(mergeInbox([monday], undone, new Set()).items.length, 3);
  const otherTab = { ...reviewed.state, searches: { [query]: { ...reviewed.state.searches[query], rev: 99 } } };
  assert.equal(undoReviewed(otherTab, reviewed.undo).searches[query].rev, 99);

  // After a two-week break the window is capped at seven days.
  assert.equal(awayTooLong(reviewed.state, query, iso(MONDAY + 14 * 24 * H)), true);
});

test("checkpoints never move backwards and deleted searches are pruned", () => {
  const state = {
    ...emptyInbox(),
    startDays: 1,
    searches: {
      "q=a": { through: iso(MONDAY), from: iso(MONDAY - 24 * H), rev: 3 },
      "q=gone": { through: iso(MONDAY), from: iso(MONDAY - 24 * H), rev: 1 },
    },
    seen: [["job_old", iso(MONDAY - 10 * 24 * H)], ["job_new", iso(MONDAY - H)]],
  };
  const older = { query: "q=a", status: "complete", items: [], total: 0, pages: 1, requested: {}, coveredThrough: iso(MONDAY - H), since: iso(MONDAY - 48 * H), freshness: "current" };
  const result = markReviewed(state, [older], ["q=a"]);
  assert.equal(result.state.searches["q=a"].through, iso(MONDAY));
  assert.equal(result.state.searches["q=a"].rev, 4);
  assert.equal(result.state.searches["q=gone"], undefined);
  assert.deepEqual(result.state.seen, [["job_new", iso(MONDAY - H)]]);
  assert.deepEqual(pruneInbox(state, []).searches, {});
});

test("saved searches and their inbox requests keep minimum pay and order", () => {
  const key = "pay=hour-25&sort=pay";
  assert.deepEqual(decodeSearches(JSON.stringify([key])), [key]);
  assert.equal(searchLabel(key), "$25+/hr · Highest pay first");
  assert.equal(searchLabel("pay=year-90000"), "$90,000+/yr");
  assert.equal(searchLabel("pay=listed"), "Pay listed");
});
