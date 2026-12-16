import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

// The repository intentionally has no TS test-loader dependency. Node's built-in
// type stripper lets this test exercise the exact TypeScript production module
// instead of maintaining a JavaScript copy that could drift.
async function loadTypeScriptModule(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  return import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source)).toString("base64")}`);
}

const domainModule = await loadTypeScriptModule("../lib/jobs/index.ts");
const companyDomainModule = await loadTypeScriptModule("../app/data/company-domains.ts");
const { calendarEvent, isDay, localDay } = await loadTypeScriptModule("../lib/follow-up.ts");

const {
  DEMO_CANONICAL_JOB_COUNT,
  DEMO_SOURCE_CATALOG_NOTICE,
  InvalidCursorError,
  JOB_MAJOR_OPTIONS,
  SOURCE_CATALOG,
  buildAtsDedupeKey,
  buildJobsUrl,
  companySlug,
  createDemoSnapshot,
  decodeJobCursor,
  deduplicateJobs,
  findCategoryPage,
  findCompanyPage,
  findStatePage,
  getFeedStats,
  getJobTerms,
  getFreshness,
  getCategoryPages,
  getCompanyPages,
  getStatePages,
  getJobById,
  getNewestFoundJobs,
  getNewestPostedJobs,
  getNewThisWeek,
  NEW_THIS_WEEK_DAYS,
  getPopularCompanies,
  isNewThisWeek,
  isPossiblyClosed,
  FOUND_TIME_DAYS,
  foundTimeLabel,
  STALE_LISTING_DAYS,
  normalizeAtsHostname,
  normalizeEmployer,
  normalizeRequisitionId,
  parseFilters,
  queryJobs,
  serializeFilters,
  sortJobsNewestFirst,
} = domainModule;
const { companyDomain, hasKnownCompanyDomain, knownCompanyDomain } = companyDomainModule;

const NOW = "2026-08-19T18:00:00.000Z";
const AS_OF = "2026-08-19T16:00:00.000Z";

function rawRecord(overrides = {}) {
  return {
    sourceRecordId: "greenhouse:record-1",
    sourceId: "greenhouse",
    companyName: "Acme, Inc.",
    canonicalEmployerId: "acme",
    title: "Product Analyst Intern",
    location: "Denver, CO",
    roleLevel: "Internship",
    workplace: "Hybrid",
    category: "Product",
    team: "Product",
    summary: "A representative test role.",
    logoText: "A",
    logoTone: "lilac",
    applicationUrl: "https://example.com/jobs/req-100",
    atsHostname: "boards.greenhouse.io",
    requisitionId: "REQ-100",
    employerPostedAt: "2026-08-19T14:00:00.000Z",
    firstSeenAt: "2026-08-19T14:30:00.000Z",
    lastSeenAt: "2026-08-19T16:00:00.000Z",
    active: true,
    ...overrides,
  };
}

test("the one shared catalog contains nine clearly labelled demo sources", () => {
  assert.equal(SOURCE_CATALOG.length, 9);
  assert.equal(new Set(SOURCE_CATALOG.map((source) => source.id)).size, 9);
  assert.equal(SOURCE_CATALOG.filter((source) => source.type === "official-ats").length, 7);
  assert.equal(SOURCE_CATALOG.filter((source) => source.type === "community-feed").length, 2);
  assert.ok(SOURCE_CATALOG.every((source) => source.isDemo));
  assert.match(DEMO_SOURCE_CATALOG_NOTICE, /demo sources/i);
});

test("the mock snapshot is deterministic and deduplicates to exactly 4,416 active jobs", () => {
  const first = createDemoSnapshot(AS_OF);
  const second = createDemoSnapshot(AS_OF);

  assert.equal(first, second, "the same snapshot should be reused within the server isolate");
  assert.equal(first.jobs.length, DEMO_CANONICAL_JOB_COUNT);
  assert.ok(first.rawRecords.length > first.jobs.length, "mirror records exercise deduplication");
  assert.ok(first.jobs.every((job) => job.active));
  const visibleJobKeys = first.jobs.map((job) => [
    job.companyName,
    job.title,
    job.location,
    job.roleLevel,
    job.workplace,
  ].join("|"));
  assert.equal(
    new Set(visibleJobKeys).size,
    DEMO_CANONICAL_JOB_COUNT,
    "every demo listing should be visibly distinct, not merely separated by requisition ID",
  );
  assert.deepEqual(
    new Set(first.rawRecords.map((record) => record.sourceId)),
    new Set(SOURCE_CATALOG.map((source) => source.id)),
  );

  const rebuiltIds = createDemoSnapshot(new Date(AS_OF)).jobs.slice(0, 100).map((job) => job.id);
  assert.deepEqual(rebuiltIds, first.jobs.slice(0, 100).map((job) => job.id));
});

test("every snapshot company has one explicit, unique logo domain mapping", () => {
  const snapshot = createDemoSnapshot(AS_OF);
  const snapshotCompanies = [...new Set(
    snapshot.jobs.map((job) => job.companyName),
  )].sort();
  const snapshotDomains = snapshotCompanies.map((company) => knownCompanyDomain(company));

  assert.ok(snapshotCompanies.every((company) => hasKnownCompanyDomain(company)));
  assert.ok(snapshotDomains.every((domain) => typeof domain === "string" && domain.length > 0));
  assert.ok(snapshotCompanies.length > 24);
  assert.equal(new Set(snapshotDomains).size, 48);
  assert.equal(knownCompanyDomain("Stripe, Inc."), "stripe.com");
  assert.equal(companyDomain("Unmapped Company"), "unmapped.com");
});

test("newest-first is global across categories and known backfills retain their old date", () => {
  const records = [
    rawRecord({
      sourceRecordId: "greenhouse:software",
      requisitionId: "SOFTWARE",
      title: "Software Engineer, New Grad",
      category: "Engineering",
      roleLevel: "New grad",
      employerPostedAt: "2026-08-19T12:00:00.000Z",
      firstSeenAt: "2026-08-19T12:30:00.000Z",
    }),
    rawRecord({
      sourceRecordId: "greenhouse:marketing",
      requisitionId: "MARKETING",
      title: "Marketing Intern",
      category: "Marketing",
      employerPostedAt: "2026-08-19T17:00:00.000Z",
      firstSeenAt: "2026-08-19T17:10:00.000Z",
      lastSeenAt: "2026-08-19T17:30:00.000Z",
    }),
    rawRecord({
      sourceRecordId: "greenhouse:finance",
      requisitionId: "FINANCE",
      title: "Financial Analyst, New Grad",
      category: "Finance",
      roleLevel: "New grad",
      employerPostedAt: "2026-08-19T15:00:00.000Z",
      firstSeenAt: "2026-08-19T15:10:00.000Z",
    }),
    rawRecord({
      sourceRecordId: "greenhouse:missing",
      requisitionId: "MISSING-DATE",
      title: "Operations Intern",
      category: "Operations",
      employerPostedAt: null,
      firstSeenAt: "2026-08-19T17:30:00.000Z",
      lastSeenAt: "2026-08-19T17:40:00.000Z",
    }),
    rawRecord({
      sourceRecordId: "greenhouse:backfill",
      requisitionId: "BACKFILL",
      title: "Cloud Engineer, New Grad",
      category: "Engineering",
      roleLevel: "New grad",
      employerPostedAt: "2026-05-31T18:00:00.000Z",
      firstSeenAt: "2026-08-19T17:50:00.000Z",
      lastSeenAt: "2026-08-19T17:55:00.000Z",
    }),
  ];

  const ordered = sortJobsNewestFirst(deduplicateJobs(records, { now: NOW }));
  assert.deepEqual(
    ordered.map((job) => job.title),
    [
      "Operations Intern",
      "Marketing Intern",
      "Financial Analyst, New Grad",
      "Software Engineer, New Grad",
      "Cloud Engineer, New Grad",
    ],
  );

  const found = ordered[0];
  const backfill = ordered.at(-1);
  assert.equal(getFreshness(found, NOW).kind, "found");
  assert.equal(getFreshness(found, NOW).label, "30 minutes ago");
  assert.equal(getFreshness(backfill, NOW).kind, "posted");
  assert.equal(getFreshness(backfill, NOW).label, "2 months ago");
  assert.equal(isNewThisWeek(backfill, NOW), false);
  assert.equal(isNewThisWeek(found, NOW), false, "missing dates never qualify as newly posted");
});

test("community feed dates stay discovery evidence instead of employer posting dates", () => {
  const [job] = deduplicateJobs([
    rawRecord({
      sourceRecordId: "simplify:community-only",
      sourceId: "simplify",
      employerPostedAt: "2026-08-19T17:59:00.000Z",
      firstSeenAt: "2026-08-19T17:30:00.000Z",
      lastSeenAt: "2026-08-19T17:45:00.000Z",
    }),
  ], { now: NOW });

  assert.equal(job.employerPostedAt, null);
  assert.equal(getFreshness(job, NOW).kind, "found");
  assert.equal(isNewThisWeek(job, NOW), false);
});

test("recency labels use readable singular time units without provenance prefixes", () => {
  const [oneHour] = deduplicateJobs([
    rawRecord({
      sourceRecordId: "greenhouse:one-hour",
      requisitionId: "ONE-HOUR",
      employerPostedAt: "2026-08-19T17:00:00.000Z",
    }),
  ], { now: NOW });
  const [oneDay] = deduplicateJobs([
    rawRecord({
      sourceRecordId: "greenhouse:one-day",
      requisitionId: "ONE-DAY",
      employerPostedAt: "2026-08-18T18:00:00.000Z",
    }),
  ], { now: NOW });

  assert.equal(getFreshness(oneHour, NOW).label, "1 hour ago");
  assert.equal(getFreshness(oneDay, NOW).label, "1 day ago");
  assert.doesNotMatch(getFreshness(oneHour, NOW).label, /posted|found/i);
});

test("ATS normalization recognizes aliases without broad requisition fuzzy matching", () => {
  assert.equal(normalizeAtsHostname("https://Boards.Greenhouse.io/acme/jobs/1"), "greenhouse.io");
  assert.equal(normalizeAtsHostname("job-boards.greenhouse.io"), "greenhouse.io");
  assert.equal(
    normalizeAtsHostname("acme.wd7.myworkdayjobs.com"),
    "acme.myworkdayjobs.com",
  );
  assert.equal(normalizeEmployer("Acme & Sons, Inc."), "acme and sons");
  assert.equal(normalizeEmployer("Base Power Company"), "base power");
  assert.equal(normalizeRequisitionId(" # req-10 "), "REQ-10");
  assert.notEqual(normalizeRequisitionId("REQ-10"), normalizeRequisitionId("REQ10"));

  const key = buildAtsDedupeKey(rawRecord());
  assert.ok(key);
  assert.equal(buildAtsDedupeKey(rawRecord({ requisitionId: null })), null);
});

test("exact ATS/employer/requisition matches merge and prefer the official record", () => {
  const official = rawRecord({
    sourceRecordId: "greenhouse:official",
    companyName: "Acme, Inc.",
    applicationUrl: "https://example.com/jobs/official",
    atsHostname: "boards.greenhouse.io",
    requisitionId: "req-100",
    employerPostedAt: "2026-08-18T10:00:00.000Z",
  });
  const communityMirror = rawRecord({
    sourceRecordId: "simplify:mirror",
    sourceId: "simplify",
    companyName: "ACME",
    applicationUrl: "https://example.com/jobs/community-copy",
    atsHostname: "job-boards.greenhouse.io",
    requisitionId: "REQ-100",
    employerPostedAt: "2026-08-19T17:00:00.000Z",
    firstSeenAt: "2026-08-19T15:00:00.000Z",
  });

  const jobs = deduplicateJobs([communityMirror, official], { now: NOW });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].primarySourceId, "greenhouse");
  assert.equal(jobs[0].applicationUrl, official.applicationUrl);
  assert.equal(jobs[0].employerPostedAt, official.employerPostedAt);
  assert.deepEqual(jobs[0].contributingSourceIds, ["greenhouse", "simplify"]);
});

test("uncertain matches, different employers, and different requisitions remain separate", () => {
  const similarWithoutIds = [
    rawRecord({ sourceRecordId: "simplify:a", sourceId: "simplify", requisitionId: null }),
    rawRecord({ sourceRecordId: "github:b", sourceId: "github-new-grad", requisitionId: null }),
  ];
  assert.equal(deduplicateJobs(similarWithoutIds, { now: NOW }).length, 2);

  const sameRequisitionDifferentEmployer = [
    rawRecord({ sourceRecordId: "greenhouse:acme", canonicalEmployerId: "acme" }),
    rawRecord({
      sourceRecordId: "greenhouse:other",
      companyName: "Other Company",
      canonicalEmployerId: "other-company",
    }),
  ];
  assert.equal(deduplicateJobs(sameRequisitionDifferentEmployer, { now: NOW }).length, 2);

  const sameEmployerDifferentRequisition = [
    rawRecord({ sourceRecordId: "greenhouse:req-100", requisitionId: "REQ-100" }),
    rawRecord({ sourceRecordId: "greenhouse:req-101", requisitionId: "REQ-101" }),
  ];
  assert.equal(deduplicateJobs(sameEmployerDifferentRequisition, { now: NOW }).length, 2);
});

test("filters parse defensively and serialize to one canonical copied URL", () => {
  const params = new URLSearchParams();
  params.set("q", "  Data   science  ");
  params.set("company", "  Acme,   Inc.  ");
  params.set("level", "new-grad");
  params.set("major", "computer-science");
  params.set("niche", "data-ml");
  params.set("location", "  New   York ");
  params.set("remote", "true");
  params.set("sponsorship", "1");
  params.set("unrestricted", "true");
  params.set("fresh", "true");
  params.set("source", "lever");
  params.set("cursor", "must-not-be-copied");

  const filters = parseFilters(params);
  assert.deepEqual(filters, {
    q: "Data science",
    company: "Acme, Inc.",
    level: "new-grad",
    major: "computer-science",
    niche: "data-ml",
    location: "New York",
    remote: true,
    sponsorship: true,
    unrestricted: true,
    fresh: true,
    pay: "", sort: "",
    term: "",
    source: "lever",
  });
  assert.equal(
    serializeFilters(filters),
    "level=new-grad&q=Data+science&company=Acme%2C+Inc.&major=computer-science&niche=data-ml&location=New+York&remote=true&sponsorship=true&unrestricted=true&fresh=true&source=lever",
  );
  assert.equal(
    buildJobsUrl(filters),
    "/jobs?level=new-grad&q=Data+science&company=Acme%2C+Inc.&major=computer-science&niche=data-ml&location=New+York&remote=true&sponsorship=true&unrestricted=true&fresh=true&source=lever",
  );

  assert.deepEqual(
    parseFilters({ level: "not-a-level", major: "invalid", niche: "finance", source: "unknown", remote: "false" }),
    { q: "", company: "", level: "all", major: "all", niche: "all", location: "", remote: false, sponsorship: false, unrestricted: false, fresh: false, term: "", source: "", pay: "", sort: "" },
  );
  assert.equal(parseFilters({ major: "business", niche: "security" }).niche, "all");
});

test("academic terms come from titles and combine with search, pagination and alerts", () => {
  const jobs = deduplicateJobs([
    "Summer 2027 Data Intern", "Data Intern, 2027 Summer", "Data Intern (Summer ’27)",
    "Autumn 2027 Data Intern", "Summer Data Intern, graduating in 2027", "Summer 2026 Data Intern",
    "2027 Data Summer Internship", "2027 Graduates Data Summer Internship",
  ].map((title, i) => rawRecord({
    title, sourceRecordId: "greenhouse:term-" + i, requisitionId: "TERM-" + i,
    applicationUrl: "https://example.com/jobs/term-" + i,
  })), { now: NOW });
  const snapshot = { asOf: NOW, rawRecords: [], jobs };
  assert.deepEqual(getJobTerms(snapshot), ["summer-2026", "summer-2027", "fall-2027"]);
  assert.equal(parseFilters({ term: "summer-no" }).term, "");
  const search = parseFilters({ q: "data", term: "Summer-2027", location: "Denver" });
  assert.equal(buildJobsUrl(search), "/jobs?q=data&term=summer-2027&location=Denver");
  assert.equal(getNewestFoundJobs(search, { snapshot, now: NOW }).items.length, 4);
  const page = queryJobs(search, { snapshot, now: NOW, limit: 2 });
  assert.equal(page.total, 4);
  assert.ok(page.nextCursor);
  assert.throws(() => queryJobs({ ...search, term: "fall-2027" },
    { snapshot, now: NOW, cursor: page.nextCursor }), InvalidCursorError);
});

test("the 24-hour filter and New badge use Timley's first-seen time at the page's clock", () => {
  const hoursBefore = (hours) => new Date(Date.parse(NOW) - hours * 3_600_000).toISOString();
  const jobs = deduplicateJobs([
    rawRecord({ sourceRecordId: "greenhouse:new-1", requisitionId: "REQ-201", applicationUrl: "https://example.com/jobs/req-201", firstSeenAt: hoursBefore(3), lastSeenAt: hoursBefore(1) }),
    rawRecord({ sourceRecordId: "greenhouse:new-2", requisitionId: "REQ-202", applicationUrl: "https://example.com/jobs/req-202", firstSeenAt: hoursBefore(23.5), lastSeenAt: hoursBefore(1) }),
    rawRecord({ sourceRecordId: "greenhouse:old-1", requisitionId: "REQ-203", applicationUrl: "https://example.com/jobs/req-203", firstSeenAt: hoursBefore(25), lastSeenAt: hoursBefore(1) }),
    rawRecord({ sourceRecordId: "greenhouse:old-2", requisitionId: "REQ-204", applicationUrl: "https://example.com/jobs/req-204", firstSeenAt: hoursBefore(24 * 5), lastSeenAt: hoursBefore(1) }),
  ], { now: NOW });
  const snapshot = { asOf: NOW, rawRecords: [], jobs };

  const all = queryJobs(parseFilters(), { snapshot, now: NOW });
  assert.equal(all.total, 4);
  assert.equal(all.items.filter((job) => job.isNew).length, 2);

  const fresh = queryJobs(parseFilters({ fresh: "true" }), { snapshot, now: NOW });
  assert.equal(fresh.total, 2);
  assert.ok(fresh.items.every((job) => job.isNew));
  assert.equal(buildJobsUrl(fresh.filters), "/jobs?fresh=true");

  // The cursor's clock keeps the window fixed while paging, even a day later.
  const first = queryJobs(parseFilters({ fresh: "true" }), { snapshot, now: NOW, limit: 1 });
  assert.ok(first.nextCursor);
  const second = queryJobs(parseFilters({ fresh: "true" }), {
    snapshot, now: hoursBefore(-30), limit: 1, cursor: first.nextCursor,
  });
  assert.equal(second.items.length, 1);
  assert.equal(second.items[0].isNew, true);
  assert.notEqual(second.items[0].id, first.items[0].id);
});

test("listings posted 60+ days ago are tagged may-be-closed and kept out of New in 24 h and behind current Newest listings", () => {
  const daysBefore = (days) => new Date(Date.parse(NOW) - days * 86_400_000).toISOString();
  assert.equal(STALE_LISTING_DAYS, 60);
  const jobs = deduplicateJobs([
    rawRecord({ sourceRecordId: "greenhouse:recent", requisitionId: "REQ-301", applicationUrl: "https://example.com/jobs/req-301", employerPostedAt: daysBefore(3), firstSeenAt: daysBefore(2), lastSeenAt: NOW }),
    rawRecord({ sourceRecordId: "greenhouse:edge", requisitionId: "REQ-302", applicationUrl: "https://example.com/jobs/req-302", employerPostedAt: daysBefore(59.9), firstSeenAt: daysBefore(59), lastSeenAt: NOW }),
    // Found by Timley an hour ago, but the source says it was posted 75 days ago.
    rawRecord({ sourceRecordId: "greenhouse:stale", requisitionId: "REQ-303", applicationUrl: "https://example.com/jobs/req-303", employerPostedAt: daysBefore(75), firstSeenAt: daysBefore(1 / 24), lastSeenAt: NOW }),
    rawRecord({ sourceRecordId: "greenhouse:undated", requisitionId: "REQ-304", applicationUrl: "https://example.com/jobs/req-304", employerPostedAt: null, firstSeenAt: daysBefore(80), lastSeenAt: NOW }),
  ], { now: NOW });
  const snapshot = { asOf: NOW, rawRecords: [], jobs };
  const byRequisition = (items, id) => items.find((job) => job.applyUrl.endsWith(id));

  const all = queryJobs(parseFilters(), { snapshot, now: NOW });
  assert.equal(all.total, 4, "stale listings stay in the feed; the tag is display-only");
  assert.equal(byRequisition(all.items, "req-303").possiblyClosed, true);
  assert.equal(byRequisition(all.items, "req-301").possiblyClosed, false);
  assert.equal(byRequisition(all.items, "req-302").possiblyClosed, false);
  // No posting date means no claim about its age.
  assert.equal(byRequisition(all.items, "req-304").possiblyClosed, false);
  assert.equal(jobs.filter((job) => isPossiblyClosed(job, NOW)).length, 1);

  const fresh = queryJobs(parseFilters({ fresh: "true" }), { snapshot, now: NOW });
  assert.equal(fresh.total, 0, "a newly found but long-posted role is not 'new'");

  const newest = getNewestPostedJobs({ limit: 2, snapshot, now: NOW });
  assert.deepEqual(newest.map((job) => job.applyUrl).sort(), [
    "https://example.com/jobs/req-301",
    "https://example.com/jobs/req-302",
  ]);
  assert.ok(newest.every((job) => !job.possiblyClosed));

  // With too few current postings (e.g. an old bundled snapshot), stale ones
  // fill in last and keep their tag instead of leaving the section empty.
  const filled = getNewestPostedJobs({ limit: 10, snapshot, now: NOW });
  assert.equal(filled.length, 3);
  assert.equal(filled.at(-1).applyUrl, "https://example.com/jobs/req-303");
  assert.equal(filled.at(-1).possiblyClosed, true);
  const onlyStale = { ...snapshot, jobs: jobs.filter((job) => isPossiblyClosed(job, NOW)) };
  assert.equal(getNewestPostedJobs({ limit: 6, snapshot: onlyStale, now: NOW }).length, 1);
});

test("cards add Timley's found time next to a posting date, only for roles found in the last 7 days", () => {
  const hoursBefore = (hours) => new Date(Date.parse(NOW) - hours * 3_600_000).toISOString();
  assert.equal(FOUND_TIME_DAYS, 7);
  const jobs = deduplicateJobs([
    // Posted two days ago, but Timley only found it 3 hours ago.
    rawRecord({ sourceRecordId: "greenhouse:found-recent", requisitionId: "REQ-501", applicationUrl: "https://example.com/jobs/req-501", employerPostedAt: hoursBefore(48), firstSeenAt: hoursBefore(3), lastSeenAt: NOW }),
    rawRecord({ sourceRecordId: "greenhouse:found-edge", requisitionId: "REQ-502", applicationUrl: "https://example.com/jobs/req-502", employerPostedAt: hoursBefore(200), firstSeenAt: hoursBefore(24 * 6.9), lastSeenAt: NOW }),
    rawRecord({ sourceRecordId: "greenhouse:found-old", requisitionId: "REQ-503", applicationUrl: "https://example.com/jobs/req-503", employerPostedAt: hoursBefore(300), firstSeenAt: hoursBefore(24 * 7), lastSeenAt: NOW }),
    // No posting date: the card already leads with "Found by Timley", so no second line.
    rawRecord({ sourceRecordId: "greenhouse:undated", requisitionId: "REQ-504", applicationUrl: "https://example.com/jobs/req-504", employerPostedAt: null, firstSeenAt: hoursBefore(2), lastSeenAt: NOW }),
  ], { now: NOW });
  const snapshot = { asOf: NOW, rawRecords: [], jobs };
  const byRequisition = (items, id) => items.find((job) => job.applyUrl.endsWith(id));

  const all = queryJobs(parseFilters(), { snapshot, now: NOW });
  assert.equal(byRequisition(all.items, "req-501").foundLabel, "3 hours ago");
  assert.equal(byRequisition(all.items, "req-502").foundLabel, "6 days ago");
  assert.equal(byRequisition(all.items, "req-503").foundLabel, undefined);
  assert.equal(byRequisition(all.items, "req-504").freshnessKind, "found");
  assert.equal(byRequisition(all.items, "req-504").foundLabel, undefined);

  // A found time in the future of the page's clock never shows.
  const recent = jobs.find((job) => job.applicationUrl.endsWith("req-501"));
  assert.equal(foundTimeLabel(recent, hoursBefore(4)), undefined);
  assert.equal(getJobById(recent.id, { snapshot, now: NOW }).foundLabel, "3 hours ago");
});

test("the RSS order puts the most recently found jobs first, whatever the company name", () => {
  const hoursBefore = (hours) => new Date(Date.parse(NOW) - hours * 3_600_000).toISOString();
  const jobs = deduplicateJobs([
    rawRecord({ sourceRecordId: "greenhouse:aaa", companyName: "Aardvark Labs", canonicalEmployerId: "aardvark", requisitionId: "REQ-401", applicationUrl: "https://example.com/jobs/req-401", employerPostedAt: hoursBefore(46), firstSeenAt: hoursBefore(40), lastSeenAt: NOW }),
    rawRecord({ sourceRecordId: "greenhouse:zzz", companyName: "Zephyr Robotics", canonicalEmployerId: "zephyr", requisitionId: "REQ-402", applicationUrl: "https://example.com/jobs/req-402", employerPostedAt: hoursBefore(30), firstSeenAt: hoursBefore(26), lastSeenAt: NOW }),
    // Found most recently, but posted 75 days ago: it goes after the current roles.
    rawRecord({ sourceRecordId: "greenhouse:old", companyName: "Backfill Corp", canonicalEmployerId: "backfill", requisitionId: "REQ-404", applicationUrl: "https://example.com/jobs/req-404", employerPostedAt: hoursBefore(75 * 24), firstSeenAt: hoursBefore(2), lastSeenAt: NOW }),
    rawRecord({ sourceRecordId: "greenhouse:mmm", companyName: "Mosaic Data", canonicalEmployerId: "mosaic", requisitionId: "REQ-403", applicationUrl: "https://example.com/jobs/req-403", employerPostedAt: hoursBefore(36), firstSeenAt: hoursBefore(30), lastSeenAt: NOW }),
  ], { now: NOW });
  const snapshot = { asOf: NOW, rawRecords: [], jobs };

  const feed = getNewestFoundJobs(parseFilters(), { snapshot, now: NOW });
  assert.equal(feed.asOf, NOW);
  assert.deepEqual(feed.items.map((job) => job.company), ["Zephyr Robotics", "Mosaic Data", "Aardvark Labs", "Backfill Corp"]);
  assert.equal(feed.items.at(-1).possiblyClosed, true);
  // The /jobs order groups roles from the same day by company, so Aardvark leads there.
  assert.equal(queryJobs(parseFilters(), { snapshot, now: NOW }).items[0].company, "Aardvark Labs");

  const capped = getNewestFoundJobs(parseFilters(), { limit: 2, snapshot, now: NOW });
  assert.deepEqual(capped.items.map((job) => job.company), ["Zephyr Robotics", "Mosaic Data"]);
  const filtered = getNewestFoundJobs(parseFilters({ company: "Aardvark Labs" }), { snapshot, now: NOW });
  assert.deepEqual(filtered.items.map((job) => job.company), ["Aardvark Labs"]);
});

test("the company filter is exact, normalized, and shareable", () => {
  const jobs = deduplicateJobs([
    rawRecord({ sourceRecordId: "greenhouse:acme-1", requisitionId: "REQ-101" }),
    rawRecord({
      sourceRecordId: "greenhouse:acme-2",
      companyName: "ACME",
      requisitionId: "REQ-102",
      applicationUrl: "https://example.com/jobs/req-102",
    }),
    rawRecord({
      sourceRecordId: "greenhouse:acme-labs",
      companyName: "Acme Labs",
      canonicalEmployerId: "acme-labs",
      requisitionId: "REQ-103",
      applicationUrl: "https://example.com/jobs/req-103",
    }),
  ], { now: NOW });
  const snapshot = { asOf: AS_OF, rawRecords: [], jobs };
  const filters = parseFilters({ company: "  Acme, Inc. " });
  const page = queryJobs(filters, { snapshot, now: NOW });

  assert.equal(serializeFilters(filters), "company=Acme%2C+Inc.");
  assert.equal(buildJobsUrl(filters), "/jobs?company=Acme%2C+Inc.");
  assert.equal(page.total, 2);
  assert.ok(page.items.every((job) => normalizeEmployer(job.company) === "acme"));
  assert.ok(page.items.every((job) => normalizeEmployer(job.company) !== "acme labs"));
});

test("company pages use stable slugs and list only employers with active public roles", () => {
  assert.equal(companySlug("Acme, Inc."), "acme");
  assert.equal(companySlug("Jane Street & Co."), "jane-street-and");
  assert.equal(companySlug("D. E. Shaw"), "d-e-shaw");
  assert.equal(companySlug("  "), null);

  const jobs = deduplicateJobs([
    rawRecord({ sourceRecordId: "greenhouse:acme-1", requisitionId: "ACME-1", applicationUrl: "https://example.com/jobs/acme-1" }),
    rawRecord({ sourceRecordId: "greenhouse:acme-2", companyName: "ACME", requisitionId: "ACME-2", applicationUrl: "https://example.com/jobs/acme-2" }),
    rawRecord({ sourceRecordId: "greenhouse:beta", companyName: "Beta Labs", canonicalEmployerId: "beta-labs", requisitionId: "BETA-1", applicationUrl: "https://example.com/jobs/beta-1" }),
  ], { now: NOW });
  const snapshot = { asOf: AS_OF, rawRecords: [], jobs };
  const pages = getCompanyPages({ snapshot, now: NOW });

  assert.deepEqual(pages.map(({ slug, activeJobs }) => [slug, activeJobs]), [["acme", 2], ["beta-labs", 1]]);
  assert.equal(findCompanyPage("beta-labs", { snapshot, now: NOW })?.name, "Beta Labs");
  for (const slug of ["missing", "Beta-Labs", "beta--labs", "../acme", ""]) {
    assert.equal(findCompanyPage(slug, { snapshot, now: NOW }), null, slug);
  }

  const inactive = { asOf: AS_OF, rawRecords: [], jobs: jobs.map((job) => ({ ...job, active: false })) };
  assert.deepEqual(getCompanyPages({ snapshot: inactive, now: NOW }), []);
});

test("state pages list states with active roles and match the location filter", () => {
  const jobs = deduplicateJobs([
    rawRecord({ sourceRecordId: "greenhouse:co-1", requisitionId: "CO-1", applicationUrl: "https://example.com/jobs/co-1", location: "Denver, CO" }),
    rawRecord({ sourceRecordId: "greenhouse:co-2", requisitionId: "CO-2", applicationUrl: "https://example.com/jobs/co-2", location: "Boulder, Colorado" }),
    rawRecord({ sourceRecordId: "greenhouse:ny", requisitionId: "NY-1", applicationUrl: "https://example.com/jobs/ny-1", location: "New York, NY" }),
    rawRecord({ sourceRecordId: "greenhouse:dc", requisitionId: "DC-1", applicationUrl: "https://example.com/jobs/dc-1", location: "Washington, DC" }),
    rawRecord({ sourceRecordId: "greenhouse:co-3", requisitionId: "CO-3", applicationUrl: "https://example.com/jobs/co-3", location: "Colorado or Remote" }),
    rawRecord({ sourceRecordId: "greenhouse:wa", requisitionId: "WA-1", applicationUrl: "https://example.com/jobs/wa-1", location: "Seattle, Washington" }),
    rawRecord({ sourceRecordId: "greenhouse:closed", requisitionId: "TX-1", applicationUrl: "https://example.com/jobs/tx-1", location: "Austin, TX", active: false }),
  ], { now: NOW });
  const snapshot = { asOf: AS_OF, rawRecords: [], jobs };
  const pages = getStatePages({ snapshot, now: NOW });

  assert.deepEqual(pages.map(({ slug, name, code, activeJobs }) => [slug, name, code, activeJobs]), [
    ["colorado", "Colorado", "CO", 3],
    ["district-of-columbia", "District of Columbia", "DC", 1],
    ["new-york", "New York", "NY", 1],
    ["washington", "Washington", "WA", 1],
  ]);
  const colorado = findStatePage("colorado", { snapshot, now: NOW });
  assert.equal(queryJobs(parseFilters({ location: colorado.code }), { snapshot, now: NOW }).total, colorado.activeJobs);
  for (const slug of ["texas", "Colorado", "co", "new--york", "../colorado", ""]) {
    assert.equal(findStatePage(slug, { snapshot, now: NOW }), null, slug);
  }
});

test("new this week groups the last seven days of finds by UTC day, newest first", () => {
  const found = (id, firstSeenAt, overrides = {}) => rawRecord({
    sourceRecordId: `greenhouse:${id}`,
    requisitionId: id.toUpperCase(),
    applicationUrl: `https://example.com/jobs/${id}`,
    title: `Software Engineer Intern ${id}`,
    employerPostedAt: firstSeenAt,
    firstSeenAt,
    lastSeenAt: "2026-08-19T16:00:00.000Z",
    ...overrides,
  });
  const jobs = deduplicateJobs([
    found("today", "2026-08-19T14:30:00.000Z"),
    found("tue-early", "2026-08-18T09:00:00.000Z"),
    found("tue-late", "2026-08-18T20:00:00.000Z"),
    found("thu", "2026-08-13T01:00:00.000Z"),
    found("too-old", "2026-08-12T17:00:00.000Z"),
    found("backfill", "2026-08-17T12:00:00.000Z", { employerPostedAt: "2026-06-01T00:00:00.000Z" }),
    found("closed", "2026-08-18T12:00:00.000Z", { active: false }),
  ], { now: NOW });
  const snapshot = { asOf: AS_OF, rawRecords: [], jobs };
  const week = getNewThisWeek({ snapshot, now: NOW });

  assert.equal(NEW_THIS_WEEK_DAYS, 7);
  assert.equal(week.total, 4);
  assert.equal(week.newestFirstSeenAt, "2026-08-19T14:30:00.000Z");
  assert.deepEqual(week.days.map(({ date, label, total }) => [date, label, total]), [
    ["2026-08-19", "Wed, Aug 19", 1],
    ["2026-08-18", "Tue, Aug 18", 2],
    ["2026-08-13", "Thu, Aug 13", 1],
  ]);
  assert.deepEqual(week.days[1].items.map((job) => job.title), [
    "Software Engineer Intern tue-late",
    "Software Engineer Intern tue-early",
  ]);

  const capped = getNewThisWeek({ snapshot, now: NOW, perDay: 1 });
  assert.equal(capped.days[1].total, 2);
  assert.deepEqual(capped.days[1].items.map((job) => job.title), ["Software Engineer Intern tue-late"]);

  assert.deepEqual(getNewThisWeek({ snapshot, now: "2026-09-30T00:00:00.000Z" }), { total: 0, newestFirstSeenAt: undefined, days: [] });
});

test("category pages list specializations with active roles and match the jobs filter", () => {
  const jobs = deduplicateJobs([
    rawRecord({ sourceRecordId: "greenhouse:swe-1", requisitionId: "SWE-1", applicationUrl: "https://example.com/jobs/swe-1", title: "Software Engineer Intern", category: "Engineering" }),
    rawRecord({ sourceRecordId: "greenhouse:swe-2", requisitionId: "SWE-2", applicationUrl: "https://example.com/jobs/swe-2", title: "Software Engineering Intern, Data Platform", category: "Engineering" }),
    rawRecord({ sourceRecordId: "greenhouse:fw", requisitionId: "FW-1", applicationUrl: "https://example.com/jobs/fw-1", title: "Firmware Engineer Intern", category: "Engineering" }),
    rawRecord({ sourceRecordId: "greenhouse:pm", requisitionId: "PM-1", applicationUrl: "https://example.com/jobs/pm-1", title: "Product Analyst Intern", category: "Product" }),
    rawRecord({ sourceRecordId: "greenhouse:closed", requisitionId: "SEC-1", applicationUrl: "https://example.com/jobs/sec-1", title: "Security Engineer Intern", category: "Security", active: false }),
  ], { now: NOW });
  const snapshot = { asOf: AS_OF, rawRecords: [], jobs };
  const pages = getCategoryPages({ snapshot, now: NOW });

  assert.deepEqual(pages.map(({ slug, label, major, activeJobs }) => [slug, label, major, activeJobs]), [
    // A role can sit in more than one specialization, exactly as on /jobs.
    ["cloud-infra", "Cloud / Infra", "computer-science", 1],
    ["data-ml", "Data / ML", "computer-science", 1],
    ["hardware-firmware", "Hardware / Firmware", "engineering", 1],
    ["product", "Product", "business", 1],
    ["software-engineering", "Software Engineering", "computer-science", 2],
  ]);
  for (const page of pages) {
    const found = findCategoryPage(page.slug, { snapshot, now: NOW });
    assert.equal(queryJobs(parseFilters({ major: found.major, niche: found.niche }), { snapshot, now: NOW }).total, found.activeJobs, page.slug);
  }
  for (const slug of ["security", "all", "Software-Engineering", "software--engineering", "../data-ml", ""]) {
    assert.equal(findCategoryPage(slug, { snapshot, now: NOW }), null, slug);
  }
});

test("the homepage company rail is ranked from recent public discoveries", () => {
  const jobs = deduplicateJobs([
    rawRecord({
      sourceRecordId: "greenhouse:alpha-1",
      companyName: "Alpha",
      canonicalEmployerId: "alpha",
      requisitionId: "ALPHA-1",
      applicationUrl: "https://example.com/jobs/alpha-1",
    }),
    rawRecord({
      sourceRecordId: "greenhouse:alpha-2",
      companyName: "Alpha",
      canonicalEmployerId: "alpha",
      requisitionId: "ALPHA-2",
      applicationUrl: "https://example.com/jobs/alpha-2",
      firstSeenAt: "2026-08-18T14:30:00.000Z",
    }),
    rawRecord({
      sourceRecordId: "greenhouse:beta",
      companyName: "Beta",
      canonicalEmployerId: "beta",
      requisitionId: "BETA-1",
      applicationUrl: "https://example.com/jobs/beta-1",
      employerPostedAt: "2026-08-19T17:30:00.000Z",
    }),
    rawRecord({
      sourceRecordId: "greenhouse:old",
      companyName: "Old Company",
      canonicalEmployerId: "old-company",
      requisitionId: "OLD-1",
      applicationUrl: "https://example.com/jobs/old-1",
      firstSeenAt: "2026-06-01T14:30:00.000Z",
    }),
    rawRecord({
      sourceRecordId: "greenhouse:senior",
      companyName: "Senior Company",
      canonicalEmployerId: "senior-company",
      requisitionId: "SENIOR-1",
      applicationUrl: "https://example.com/jobs/senior-1",
      title: "Senior Product Analyst",
      roleLevel: "New grad",
    }),
  ], { now: NOW });
  const snapshot = { asOf: AS_OF, rawRecords: [], jobs };
  const companies = getPopularCompanies({ snapshot, now: NOW, recentDays: 30 });

  assert.deepEqual(companies, [
    { name: "Alpha", domain: undefined, recentPostings: 2 },
    { name: "Beta", domain: undefined, recentPostings: 1 },
    { name: "Senior Company", domain: undefined, recentPostings: 1 },
  ]);
  assert.throws(
    () => getPopularCompanies({ snapshot, now: NOW, recentDays: 0 }),
    /recentDays must be an integer between 1 and 365/,
  );
});

test("major search restores the original Timley taxonomy", () => {
  assert.deepEqual(
    JOB_MAJOR_OPTIONS.map(({ label, niches }) => [label, niches.map((niche) => niche.label)]),
    [
      ["All majors", ["All roles"]],
      ["Computer Science", ["All CS roles", "Software Engineering", "Cloud / Infra", "Site Reliability", "Security", "Data / ML", "Quant"]],
      ["Engineering", ["All engineering", "Hardware / Firmware", "Electrical", "Mechanical", "Civil", "Aerospace", "Manufacturing", "Industrial", "Materials"]],
      ["Business", ["All business", "Finance", "Consulting", "Accounting", "Operations", "Product", "Marketing", "Supply Chain"]],
    ],
  );

  for (const major of JOB_MAJOR_OPTIONS.filter((option) => option.id !== "all")) {
    for (const niche of major.niches.filter((option) => option.id !== "all")) {
      const page = queryJobs(parseFilters({ major: major.id, niche: niche.id }), {
        limit: 1,
        asOf: AS_OF,
        now: NOW,
      });
      assert.ok(page.total > 0, `${major.label} / ${niche.label} should have matching jobs`);
    }
  }
});

test("cursor pagination walks every job once, including equal-boundary-safe tuple ordering", () => {
  const filters = parseFilters();
  const seen = [];
  let cursor;
  let expectedTotal;
  let pageCount = 0;

  do {
    const page = queryJobs(filters, { cursor, limit: 60, asOf: AS_OF, now: NOW });
    expectedTotal ??= page.total;
    assert.equal(page.total, expectedTotal);
    assert.ok(page.items.length <= 60);
    seen.push(...page.items.map((item) => item.id));
    cursor = page.nextCursor ?? undefined;
    pageCount += 1;
    assert.ok(pageCount < 100, "pagination should terminate");
  } while (cursor);

  assert.equal(expectedTotal, DEMO_CANONICAL_JOB_COUNT);
  assert.equal(seen.length, expectedTotal);
  assert.equal(new Set(seen).size, expectedTotal);
});

test("cursors preserve their snapshot and cannot be reused with different filters", () => {
  const filters = parseFilters({ level: "internship", remote: "true" });
  const first = queryJobs(filters, { limit: 30, asOf: AS_OF, now: NOW });
  assert.ok(first.nextCursor);
  const decoded = decodeJobCursor(first.nextCursor);
  assert.equal(decoded.asOf, AS_OF);
  assert.equal(decoded.evaluatedAt, NOW);

  const second = queryJobs(filters, {
    cursor: first.nextCursor,
    limit: 30,
    // A later request clock must not shift freshness/filter semantics mid-walk.
    now: "2026-08-20T18:00:00.000Z",
  });
  assert.equal(second.asOf, first.asOf);
  assert.equal(second.evaluatedAt, first.evaluatedAt);
  assert.equal(
    first.items.some((item) => second.items.some((candidate) => candidate.id === item.id)),
    false,
  );

  assert.throws(
    () => queryJobs(parseFilters({ level: "new-grad", remote: "true" }), {
      cursor: first.nextCursor,
      limit: 30,
    }),
    InvalidCursorError,
  );
  assert.throws(
    () => queryJobs(parseFilters({ level: "internship", remote: "true", major: "business" }), {
      cursor: first.nextCursor,
      limit: 30,
    }),
    InvalidCursorError,
  );
  assert.throws(
    () => queryJobs(filters, { cursor: "not_a_valid_cursor", limit: 30 }),
    InvalidCursorError,
  );
});

test("filters run before pagination and source filters include contributing mirrors", () => {
  const page = queryJobs(parseFilters({ source: "simplify" }), {
    limit: 36,
    asOf: AS_OF,
    now: NOW,
  });
  assert.ok(page.total > 0);
  assert.ok(page.items.every((item) => item.sourceNames.includes("Simplify community feed")));

  const remoteInternships = queryJobs(
    parseFilters({ level: "internship", remote: "true", sponsorship: "true" }),
    { limit: 60, asOf: AS_OF, now: NOW },
  );
  assert.ok(remoteInternships.total > 0);
  assert.ok(remoteInternships.items.every((item) => item.roleLevel === "Internship"));
  assert.ok(remoteInternships.items.every((item) => item.workplace === "Remote"));
  assert.ok(remoteInternships.items.every((item) => item.sponsorship === "Confirmed"));

  const everything = queryJobs(parseFilters({}), { limit: 60, asOf: AS_OF, now: NOW });
  const unrestricted = queryJobs(parseFilters({ unrestricted: "true" }), { limit: 60, asOf: AS_OF, now: NOW });
  assert.ok(unrestricted.total > 0);
  assert.ok(unrestricted.total < everything.total, "listed restrictions are filtered out");
  assert.ok(unrestricted.items.every((item) => !item.listedRestriction && item.sponsorship !== "Not offered"));
  assert.ok(everything.items.some((item) => item.listedRestriction), "the demo feed carries listed restrictions");
  assert.ok(everything.items.every((item) => !(item.listedRestriction && item.sponsorship)),
    "an employer-checked sponsorship fact replaces the listed one");

  const softwareRoles = queryJobs(
    parseFilters({ major: "computer-science", niche: "software-engineering" }),
    { limit: 60, asOf: AS_OF, now: NOW },
  );
  assert.ok(softwareRoles.total > 0);
  assert.ok(softwareRoles.items.every((item) => /software/i.test(item.title)));

  const supplyChainRoles = queryJobs(
    parseFilters({ major: "business", niche: "supply-chain" }),
    { limit: 60, asOf: AS_OF, now: NOW },
  );
  assert.ok(supplyChainRoles.total > 0);
  assert.ok(supplyChainRoles.items.every((item) => /supply chain/i.test(item.title)));
});

test("homepage newest listings break same-day ties by discovery time, not company name", () => {
  const sameDay = "2026-08-18T00:00:00.000Z";
  const records = [
    ["Alpha Robotics", "REQ-201", "2026-08-19T09:00:00.000Z"],
    ["Mid Systems", "REQ-202", "2026-08-19T13:00:00.000Z"],
    ["Zeta Labs", "REQ-203", "2026-08-19T17:00:00.000Z"],
  ].map(([companyName, requisitionId, firstSeenAt], index) =>
    rawRecord({
      sourceRecordId: `greenhouse:tie-${index}`,
      companyName,
      canonicalEmployerId: companyName.toLowerCase().replace(/\s+/g, "-"),
      logoText: companyName[0],
      applicationUrl: `https://example.com/jobs/${requisitionId.toLowerCase()}`,
      requisitionId,
      employerPostedAt: sameDay,
      firstSeenAt,
      lastSeenAt: firstSeenAt,
    }),
  );
  const older = rawRecord({
    sourceRecordId: "greenhouse:older",
    companyName: "Aardvark Co",
    canonicalEmployerId: "aardvark-co",
    logoText: "A",
    applicationUrl: "https://example.com/jobs/req-200",
    requisitionId: "REQ-200",
    employerPostedAt: "2026-08-17T00:00:00.000Z",
    firstSeenAt: "2026-08-19T17:30:00.000Z",
    lastSeenAt: "2026-08-19T17:30:00.000Z",
  });
  const snapshot = Object.freeze({
    ...createDemoSnapshot(AS_OF),
    jobs: deduplicateJobs([...records, older], { now: AS_OF }),
  });
  const newest = getNewestPostedJobs({ limit: 6, snapshot, now: NOW });
  assert.deepEqual(
    newest.map((job) => job.company),
    ["Zeta Labs", "Mid Systems", "Alpha Robotics", "Aardvark Co"],
  );
});

test("stats, details, and homepage newest jobs share the same snapshot semantics", () => {
  const stats = getFeedStats({ asOf: AS_OF, now: NOW });
  assert.equal(stats.activeJobs, DEMO_CANONICAL_JOB_COUNT);
  assert.equal(stats.currentSources, 9);
  assert.equal(stats.healthySources, 9);
  assert.equal(stats.lastCompleteUpdateAt, AS_OF);
  assert.ok(stats.addedToday >= 0);
  assert.ok(stats.addedThisWeek >= stats.addedToday);

  const firstPage = queryJobs(parseFilters(), { limit: 1, asOf: AS_OF, now: NOW });
  const detail = getJobById(firstPage.items[0].id, { asOf: AS_OF, now: NOW });
  assert.deepEqual(detail, firstPage.items[0]);
  assert.equal(getJobById("missing-job", { asOf: AS_OF, now: NOW }), null);

  const newestPosted = getNewestPostedJobs({ limit: 6, asOf: AS_OF, now: NOW });
  assert.equal(newestPosted.length, 6);
  assert.ok(newestPosted.every((job) => job.freshnessKind === "posted"));
  assert.ok(newestPosted.every((job) => job.postedAt));

  const fallbackCapturedAt = "2026-08-19T15:55:00.000Z";
  const fallbackSnapshot = Object.freeze({
    ...createDemoSnapshot(AS_OF),
    fallbackCapturedAt,
  });
  const fallbackStats = getFeedStats({ snapshot: fallbackSnapshot, now: NOW });
  assert.equal(fallbackStats.lastCompleteUpdateAt, fallbackCapturedAt);
  assert.ok(
    fallbackStats.sourceHealth.every(
      (source) => source.lastSuccessfulUpdateAt === fallbackCapturedAt,
    ),
  );
});

test("follow-up dates are local days and reject impossible or corrupt values", () => {
  assert.equal(localDay(new Date(2028, 1, 29, 23, 59)), "2028-02-29");
  assert.ok(isDay("2028-02-29"));
  for (const day of ["2027-02-29", "2027-03-00", "2027-13-10", "2027-04-21Z", null, {}]) {
    assert.equal(isDay(day), false);
    assert.throws(() => calendarEvent("a", "b", day), RangeError);
  }
});

test("calendar exports preserve the chosen day, escape text and fold UTF-8 lines", () => {
  const ics = calendarEvent("job_12", "R&D, LLC; 東京".repeat(7) + "\r\nURL:example", "2027-06-13", new Date("2026-12-11T12:30:06.123Z"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.ok(ics.split("\r\n").every(line => Buffer.byteLength(line) <= 75));
  const unfolded = ics.replaceAll("\r\n ", "");
  assert.ok(unfolded.includes("DTSTAMP:20261211T123006Z\r\nDTSTART;VALUE=DATE:20270613"));
  assert.ok(unfolded.includes("R&D\\, LLC\\; 東京"));
  assert.equal(unfolded.match(/\r\nURL:/g).length, 1);
  assert.ok(unfolded.includes("URL:https://timley.dev/jobs/job_12"));
});

const tracker = await loadTypeScriptModule("../lib/tracker.ts");
const personalJob = {
  personal: true, id: "local_12345678-1234-1234-1234-1234567890ab",
  title: "Design Intern", company: "Campus, Inc.", location: "Denver", applyUrl: "",
};

test("personal jobs can omit a link and never enter public listing refreshes or calendar URLs", () => {
  assert.equal(tracker.isPersonalRecord(personalJob), true);
  assert.equal(tracker.isPersonalRecord({ ...personalJob, id: "job_123" }), false);
  assert.equal(tracker.isPersonalRecord({ ...personalJob, company: " " }), false);
  assert.equal(tracker.isPersonalRecord({ ...personalJob, legacyIds: ["job_foo"] }), false);
  for (const applyUrl of ["http://jobs.example.org/", "/jobs", "https://a:b@jobs.example.org/", "javascript:void(0)"]) {
    assert.equal(tracker.personalLink(applyUrl), null);
    assert.equal(tracker.isPersonalRecord({ ...personalJob, applyUrl }), false);
  }
  assert.equal(tracker.personalLink("https://jobs.example.org"), "https://jobs.example.org/");
  assert.deepEqual(tracker.publicJobIds([personalJob, { id: "job_1" }]), ["job_1"]);
  const event = calendarEvent(personalJob.id, personalJob.title, "2027-01-01").replaceAll("\r\n ", "");
  assert.ok(event.includes("URL:https://timley.dev/saved#listing-" + personalJob.id));
  assert.ok(!event.includes("/jobs/local_"));
});

test("confirmation keeps notes, follow-up and original application date across stage changes", () => {
  const initial = { status: "saved", note: "Ask about housing", followUp: "2027-01-10" };
  const applied = tracker.changeStatus(initial, "applied", "2027-01-01");
  assert.deepEqual(applied, { ...initial, status: "applied", appliedOn: "2027-01-01" });
  const interview = tracker.changeStatus(applied, "interviewing", "2027-02-01");
  assert.equal(interview.appliedOn, applied.appliedOn);
  assert.equal(tracker.changeStatus(interview, "applied", "2027-02-02").appliedOn, applied.appliedOn);
  assert.equal(tracker.changeStatus(interview, "saved", "2027-02-02").appliedOn, undefined);
  assert.equal(tracker.changeStatus(initial, "interviewing", "2027-02-02").appliedOn, undefined);
  assert.equal(tracker.matchesTracker(personalJob, interview, "  campus design DENVER  housing "), true);
  assert.equal(tracker.matchesTracker(personalJob, interview, "campus finance"), false);
  assert.ok(tracker.sameListing({ id: "fresh", legacyIds: ["older"] }, { id: "older" }));
});

test("CSV download quotes spreadsheet values and excludes private notes by default", () => {
  const workflow = { status: "offer", note: 'private "interview"\nnotes', appliedOn: "2027-01-01" };
  const entries = [{ job: personalJob, workflow }];
  const csv = tracker.trackerCsv(entries);
  assert.ok(csv.includes('"Campus, Inc.","Design Intern","Denver","Offer","2027-01-01"'));
  assert.ok(!csv.includes("private"));
  assert.ok(tracker.trackerCsv(entries, true).includes('"private ""interview""\nnotes"'));
  for (const title of ["=test", " @name", "+date", "\t-1", "＋10"]) {
    assert.ok(tracker.trackerCsv([{ job: { ...personalJob, title }, workflow }]).includes('"' + "'" + title + '"'));
  }
});

test("related openings match the field and level, exclude stale roles, and diversify companies", () => {
  const base = deduplicateJobs([rawRecord()], { now: NOW })[0];
  const job = (id, options = {}) => ({
    ...base, id, normalizedEmployer: id, companyName: id, applicationUrl: "https://jobs.example.org/" + id,
    title: "Product Intern Summer 2027", ...options,
  });
  const jobs = [
    job("current"), job("other-field", { category: "Technical" }),
    job("other-level", { roleLevel: "New grad" }), job("other-term", { title: "Product Intern Fall 2027" }),
    job("hidden", { eligibilityStatus: "quarantined" }), job("inactive", { active: false }),
    job("future", { firstSeenAt: "2027-01-01T00:00:00.000Z" }),
    job("old", { employerPostedAt: "2026-01-01T00:00:00.000Z" }),
    job("a"), job("a2", { normalizedEmployer: "a" }), job("b"), job("c"), job("d"),
  ];
  const snapshot = { asOf: NOW, jobs };
  assert.deepEqual(domainModule.relatedJobs("current", snapshot, NOW).map(item => item.id), ["a", "b", "c"]);
  assert.deepEqual(domainModule.relatedJobs("missing", snapshot, NOW), []);
});

test("search suggestions use only visible roles, collapse duplicates and never include contact fields", () => {
  const job = { ...createDemoSnapshot(AS_OF).jobs[0], title: "Business Analyst Intern - Summer 2027",
    titleQuality: "complete", companyName: "Maple", location: "Denver, CO", eligibilityStatus: "accepted",
    summary: "secret-test", firstSeenAt: AS_OF };
  const excluded = { ...job, companyName: "Omitted", title: "Private", location: "Seattle, WA" };
  const snapshot = { asOf: AS_OF, jobs: [job, { ...job, companyName: "maple" },
    { ...job, title: "Truncated...", location: "Remote" }, { ...excluded, active: false },
    { ...excluded, eligibilityStatus: "quarantined" }, { ...excluded, firstSeenAt: "2026-08-22T23:00:00Z" }] };
  assert.deepEqual(domainModule.getSearchSuggestions(snapshot),
    { titles: ["Business Analyst Intern"], companies: ["Maple"], places: ["Denver, CO"] });
});

test("suggestion ranking supports word prefixes, mixed case, technical terms and a strict limit", async () => {
  const { searchOptions } = await loadTypeScriptModule("../lib/search-options.ts");
  const data = { titles: ["Software Engineer", "Sales Intern", "Engineering Intern", "C++ Engineer", "C# Engineer", "Chemistry"],
    companies: ["Software", "Coffee Company"], places: ["Denver, CO", "Montréal", "San Jose, CA"] };
  assert.equal(searchOptions(data, "q", "SOFTWARE")[0].kind, "Company");
  assert.equal(searchOptions(data, "q", "engi soft")[0].name, "Software Engineer");
  assert.deepEqual(searchOptions(data, "q", "C++").map(s => s.name), ["C++ Engineer"]);
  assert.equal(searchOptions(data, "location", "montreal")[0].name, "Montréal");
  assert.equal(searchOptions(data, "location", "jose")[0].name, "San Jose, CA");
  assert.equal(searchOptions(data, "q", "").length, 5);
  assert.deepEqual(searchOptions(data, "q", "NoSuchThing"), []);
});

test("empty searches suggest only productive changes and preserve visa filters and the feed count", () => {
  const snapshot = createDemoSnapshot(AS_OF);
  const query = { snapshot, now: AS_OF };
  for (const filters of [
    { q: "software", location: "Nonexistentplacezz", level: "internship" },
    { q: "analyst", term: "spring-2099", unrestricted: true },
    { major: "computer-science", niche: "data-ml", q: "NotARealJob", sponsorship: true },
    { q: "software", location: "Nowherezz", company: "Missingcompanyzz" },
  ]) {
    assert.equal(queryJobs(filters, query).total, 0);
    const choices = domainModule.broaderSearches(parseFilters(filters), snapshot, AS_OF);
    if (filters.company) assert.equal(choices.length, 0);
    else assert.ok(choices.length > 0 && choices.length <= 3);
    for (const { href, total } of choices) {
      const next = parseFilters(new URL(href, "https://timley.dev").searchParams);
      assert.equal(next.sponsorship, Boolean(filters.sponsorship));
      assert.equal(next.unrestricted, Boolean(filters.unrestricted));
      assert.ok(total > 0);
      assert.equal(queryJobs(next, query).total, total);
    }
  }
});

test("comparison preserves the chosen side across filters and ID changes, without repeating a job", () => {
  const a = { job: personalJob };
  const b = { job: { id: "job_2", legacyIds: ["job_previous"] } };
  const c = { job: { id: "job_3" } };
  const visible = [a, b, c];
  assert.deepEqual(tracker.comparisonPair(visible, []), [a, b]);
  assert.deepEqual(tracker.comparisonPair(visible, ["job_previous", "job_3"]), [b, c]);
  assert.deepEqual(tracker.comparisonPair([b, c], ["gone", "job_2"]), [c, b]);
  assert.deepEqual(tracker.comparisonPair(visible, ["job_previous", "job_2"]), [b, a]);
  assert.equal(tracker.comparisonPair([a], []), null);
});

test("comparison distinguishes reported restrictions from confirmed sponsorship and preserves calendar dates", () => {
  const workflow = { status: "applied", note: "Private", followUp: "2027-03-09", appliedOn: "2027-02-28" };
  const job = { id: "job_1", compensation: "$20 per hour", deadline: "2027-03-14", listedRestriction: "No sponsorship" };
  const facts = tracker.comparisonFacts({ job, workflow }, ["job_1"]);
  assert.equal(facts.Availability, "No longer in feed");
  assert.equal(facts.Pay, "$20 per hour");
  assert.equal(facts["Visa support"], "No sponsorship (reported by source)");
  assert.equal(tracker.visaLabel({ ...job, sponsorship: "Confirmed" }), "Confirmed");
  assert.equal(facts["Apply by"], "Mar 14, 2027");
  assert.equal(facts["Follow-up"], "Mar 9, 2027");
  assert.equal(facts["Applied on"], "Feb 28, 2027");
  assert.ok(!JSON.stringify(facts).includes("Private"));
  const personal = tracker.comparisonFacts({ job: personalJob, workflow }, []);
  assert.equal(personal.Location, personalJob.location);
  assert.equal(personal.Pay, undefined);
  assert.equal(personal["Visa support"], undefined);
  assert.equal(tracker.trackerDate("unknown"), "");
});

test("pay comparisons require unambiguous dollar amounts, periods and ordered endpoints", () => {
  const { parsePay } = domainModule;
  for (const [raw, unit, min, max] of [
    ["$40.50–$50.00 per hour", "hour", 40.5, 50],
    ["$60/hr", "hour", 60, 60],
    ["$82.5k to $110k/yr", "year", 82500, 110000],
    ["$80,000-$110,000 USD per year", "year", 80000, 110000],
    ["$118,000-$176,000 annually", "year", 118000, 176000],
    ["USD $20 hourly", "hour", 20, 20],
  ]) assert.deepEqual(parsePay(raw), { unit, min, max }, raw);
  for (const raw of ["", "Competitive", "$451", "$500/mo", "$20-$15/hr", "$90-110k/yr",
    "CA$20/hr", "$15/hour + benefits", "$80,000/hr", "$5/yr", "$0/hr", "$4,2/hour", undefined]) {
    assert.equal(parsePay(raw), undefined, raw);
  }
  assert.equal(serializeFilters({ pay: "hour-0", sort: "pay" }), "");
  assert.equal(serializeFilters({ pay: "listed", sort: "pay" }), "pay=listed");
  assert.equal(serializeFilters({ pay: "year-75000", sort: "pay" }), "pay=year-75000&sort=pay");
});

test("the guide uses each visible starting rate once and filters by that same lower endpoint", () => {
  const demo = createDemoSnapshot(AS_OF);
  const jobs = ["$22 to $80/hr", "$28/hr", "$40/hr", "$30/hr", "$88k/yr", "$18/day", undefined, "$70/hr"]
    .map((compensation, i) => ({ ...demo.jobs[i], roleLevel: i === 4 ? "New grad" : "Internship",
      firstSeenAt: AS_OF, compensation, active: i !== 7 }));
  const snapshot = { ...demo, jobs };
  const summary = domainModule.getPaySummary(snapshot);
  assert.deepEqual([summary.total, summary.listed, summary.hour.count, summary.year.count], [7, 6, 4, 1]);
  assert.equal(summary.hour.median, 29);
  assert.equal(summary.year.median, 88000);
  assert.equal(domainModule.getPaySummary(snapshot, "internship").year.median, null);
  for (const { floor, count } of summary.hour.steps) {
    assert.equal(queryJobs({ pay: "hour-" + floor }, { snapshot }).total, count);
  }
  assert.equal(queryJobs({ pay: "listed" }, { snapshot }).total, summary.listed);
  const filter = { pay: "hour-25", sort: "pay" };
  const a = queryJobs(filter, { snapshot, limit: 2 });
  const b = queryJobs(filter, { snapshot, cursor: a.nextCursor, limit: 2 });
  assert.deepEqual([...a.items, ...b.items].map(job => job.payScale.min), [40, 30, 28]);
  assert.equal(b.nextCursor, null);
  assert.throws(() => queryJobs({ pay: "hour" }, { snapshot, cursor: a.nextCursor }), InvalidCursorError);
  const changed = { ...snapshot, jobs: jobs.map((job, i) => i === 1 ? { ...job, compensation: "$75/hr" } : job) };
  assert.throws(() => queryJobs(filter, { snapshot: changed, cursor: a.nextCursor }), InvalidCursorError);
});

test("account backups retain only bounded, canonical search filters and public IDs", async () => {
  const { backup, validName } = await loadTypeScriptModule("../supabase/functions/timley-account/account-data.ts");
  for (const name of ["bob", "tim_2027", "a".repeat(30)]) assert.ok(validName(name));
  for (const name of ["12a", "ab", "a".repeat(31), "a.b", "a@b.org", null, ["bob"]]) assert.ok(!validName(name));
  const lib = { ids: ["job_81ac"], searches: ["q=New+York&pay=listed"] };
  assert.deepEqual(backup({ ...lib, notes: "private", ids: [...lib.ids, ...lib.ids] }), lib);
  for (const ids of [["personal_81ac"], ["https://example.org"], Array(101).fill("job_a"), [null]]) {
    assert.equal(backup({ ...lib, ids }), null);
  }
  for (const searches of [[""], ["?q=test"], ["note=private"], ["q=x&apply=y"], Array(13).fill("q=engineer")]) {
    assert.equal(backup({ ...lib, searches }), null);
  }
});
