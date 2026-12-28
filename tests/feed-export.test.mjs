import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import {
  exportPageUrl,
  fetchPublicRows,
  isRetryable,
  MAX_ATTEMPTS,
  PAGE_SIZE,
  PUBLIC_JOB_FIELDS,
  publicRow,
  RETENTION_DAYS,
  runExport,
  shardRows,
  shouldExport,
  supabaseTarget,
  validateRows,
} from "../scripts/export-feed-snapshot.mjs";

const NOW = Date.parse("2026-09-28T07:05:00.000Z");

function row(index, overrides = {}) {
  return {
    id: `row-${String(index).padStart(5, "0")}`,
    title: "Software Engineer Intern",
    company: "Acme",
    primary_apply_url: `https://jobs.lever.co/acme/${index}`,
    first_seen_at: "2026-09-20T06:15:00.000Z",
    is_active: true,
    ...overrides,
  };
}

/** A PostgREST stand-in that pages a fixed table and reports its size. */
function repository(rows, { status = 200, failures = [] } = {}) {
  const requests = [];
  return {
    requests,
    fetchImpl: async (input) => {
      const url = new URL(String(input));
      requests.push(url);
      if (status !== 200) return new Response("restricted", { status });
      // `failures` lists, per request in order, a status to answer with instead (or "network").
      const failure = failures[requests.length - 1];
      if (failure === "network") throw new TypeError("fetch failed");
      if (failure) return new Response("canceling statement due to statement timeout", { status: failure });
      const offset = Number(url.searchParams.get("offset"));
      const page = rows.slice(offset, offset + Number(url.searchParams.get("limit")));
      return Response.json(page, { headers: { "content-range": `${offset}-${offset + page.length - 1}/${rows.length}` } });
    },
  };
}

async function committedCopy(rowCount) {
  const directory = await mkdtemp(join(tmpdir(), "timley-feed-"));
  const rows = Array.from({ length: rowCount }, (_, index) => row(index));
  const shards = shardRows(rows);
  await Promise.all(shards.map((shard, index) =>
    writeFile(join(directory, `jobs-${String(index).padStart(2, "0")}.json`), JSON.stringify(shard)),
  ));
  await writeFile(join(directory, "captured-at.json"), JSON.stringify({ capturedAt: "2026-08-31T22:15:17.000Z" }));
  return pathToFileURL(`${directory}/`);
}

async function readSnapshot(dataDir) {
  const shards = await Promise.all(Array.from({ length: 11 }, (_, index) =>
    readFile(new URL(`jobs-${String(index).padStart(2, "0")}.json`, dataDir), "utf8").then(JSON.parse),
  ));
  const { capturedAt } = JSON.parse(await readFile(new URL("captured-at.json", dataDir), "utf8"));
  return { rows: shards.flat(), capturedAt };
}

test("only production builds export unless explicitly configured", () => {
  assert.equal(shouldExport({ VERCEL_ENV: "production" }), true);
  assert.equal(shouldExport({ VERCEL_ENV: "preview" }), false);
  assert.equal(shouldExport({}), false);
  assert.equal(shouldExport({ TIMLEY_EXPORT_FEED: "true" }), true);
  assert.equal(shouldExport({ VERCEL_ENV: "production", TIMLEY_EXPORT_FEED: "false" }), false);
  assert.equal(shouldExport({ VERCEL_ENV: "production", TIMLEY_USE_DEMO_JOBS: "true" }), false);
});

test("the export only ever uses a publishable key over HTTPS", () => {
  const defaults = supabaseTarget({});
  assert.match(defaults.key, /^sb_publishable_/);
  assert.equal(supabaseTarget({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_nope" }).key, defaults.key);
  assert.equal(supabaseTarget({ NEXT_PUBLIC_SUPABASE_URL: "http://insecure.example" }).url, defaults.url);
  assert.equal(supabaseTarget({ NEXT_PUBLIC_SUPABASE_URL: "https://other.supabase.co/rest" }).url, "https://other.supabase.co");
});

test("exports request active listings inside the retention window", () => {
  const cutoff = new Date(NOW - RETENTION_DAYS * 86_400_000);
  const url = exportPageUrl("https://project.supabase.co", cutoff, 2000);
  assert.equal(url.searchParams.get("is_active"), "eq.true");
  assert.equal(url.searchParams.get("first_seen_at"), "gte.2026-06-30T07:05:00.000Z");
  assert.equal(url.searchParams.get("or"), "(posted_date.is.null,posted_date.gte.2026-06-30)");
  assert.equal(url.searchParams.get("order"), "id.asc");
  assert.equal(url.searchParams.get("offset"), "2000");
  assert.equal(url.searchParams.get("limit"), String(PAGE_SIZE));
  assert.ok(PAGE_SIZE <= 250, "pages stay small enough to finish inside the statement timeout");
  assert.equal(url.searchParams.get("select"), PUBLIC_JOB_FIELDS.join(","));
});

test("the export field list and retention match the live reader", async () => {
  const live = await readFile(new URL("../lib/jobs/live.ts", import.meta.url), "utf8");
  const selectBlock = live.match(/const SELECT_FIELDS = \[([\s\S]*?)\]\.join/)?.[1] ?? "";
  assert.deepEqual([...selectBlock.matchAll(/"([a-z_]+)"/g)].map((match) => match[1]), PUBLIC_JOB_FIELDS);
  assert.equal(Number(live.match(/export const RETENTION_DAYS = (\d+);/)?.[1]), RETENTION_DAYS);
});

test("pages are read completely and captured before the export began", async () => {
  const rows = Array.from({ length: 2345 }, (_, index) => row(index));
  const { fetchImpl, requests } = repository(rows);
  const exported = await fetchPublicRows({ url: "https://project.supabase.co", key: "sb_publishable_x", now: NOW, fetchImpl });
  assert.equal(exported.rows.length, 2345);
  assert.equal(requests.length, Math.ceil(2345 / PAGE_SIZE));
  assert.equal(exported.capturedAt, "2026-09-28T06:50:00.000Z");
});

test("the export leaves out employer checks and columns the website never reads", () => {
  const verified = { status: "verified", title: "Software Engineer Intern" };
  assert.deepEqual(publicRow({ id: "a", updated_at: "2026-09-28T00:00:00Z", employer_evidence: verified }),
    { id: "a", employer_evidence: verified });
  for (const evidence of [{ status: "unsupported" }, { status: "retry" }, null, undefined]) {
    assert.deepEqual(publicRow({ id: "b", employer_evidence: evidence }), { id: "b", employer_evidence: null });
  }
});

test("a statement timeout or network blip is retried with backoff instead of falling back", async () => {
  const rows = Array.from({ length: 600 }, (_, index) => row(index));
  // First page: 500 (statement timeout) then 503; second page: one network error.
  const { fetchImpl, requests } = repository(rows, { failures: [500, 503, undefined, "network"] });
  const delays = [];
  const exported = await fetchPublicRows({
    url: "https://project.supabase.co", key: "sb_publishable_x", now: NOW, fetchImpl,
    sleep: async (ms) => { delays.push(ms); },
  });
  assert.equal(exported.rows.length, 600);
  assert.deepEqual(exported.rows, rows.map(publicRow));
  assert.equal(requests.length, Math.ceil(600 / PAGE_SIZE) + 3);
  assert.deepEqual(delays, [2000, 4000, 2000]);
});

test("only transient failures are retried", () => {
  for (const code of ["upstream_http_500", "upstream_http_503", "upstream_http_408", "upstream_http_429"]) {
    assert.equal(isRetryable(new Error(code)), true, code);
  }
  for (const code of ["upstream_http_402", "upstream_http_401", "upstream_http_400", "upstream_invalid_json_shape", "upstream_missing_count"]) {
    assert.equal(isRetryable(new Error(code)), false, code);
  }
  assert.equal(isRetryable(new TypeError("fetch failed")), true);
});

test("a persistent outage gives up after the last attempt and keeps the committed snapshot", async () => {
  const dataDir = await committedCopy(5000);
  const before = await readSnapshot(dataDir);
  const { fetchImpl, requests } = repository([], { failures: Array(10).fill(500) });
  const delays = [];
  const result = await runExport({
    env: { VERCEL_ENV: "production" }, dataDir, fetchImpl, now: NOW,
    sleep: async (ms) => { delays.push(ms); },
  });
  assert.deepEqual(result, { status: "kept-committed", reason: "upstream_http_500" });
  assert.equal(requests.length, MAX_ATTEMPTS);
  assert.deepEqual(delays, [2000, 4000, 8000]);
  assert.deepEqual(await readSnapshot(dataDir), before);
});

test("a quota restriction is not retried", async () => {
  const { fetchImpl, requests } = repository([], { status: 402 });
  await assert.rejects(
    fetchPublicRows({ url: "https://project.supabase.co", key: "sb_publishable_x", now: NOW, fetchImpl, sleep: () => assert.fail("402 must not wait") }),
    /upstream_http_402/,
  );
  assert.equal(requests.length, 1);
});

test("implausible exports are refused", () => {
  const rows = Array.from({ length: 10 }, (_, index) => row(index));
  assert.doesNotThrow(() => validateRows(rows, { minimumRows: 10 }));
  assert.throws(() => validateRows(rows, { minimumRows: 11 }), /export_too_small/);
  assert.throws(() => validateRows([...rows, rows[0]], { minimumRows: 1 }), /export_duplicate_ids/);
  assert.throws(() => validateRows([...rows, row(99, { is_active: false })], { minimumRows: 1 }), /export_inactive_row/);
  const incomplete = rows.map((item, index) => index < 5 ? { ...item, title: "" } : item);
  assert.throws(() => validateRows(incomplete, { minimumRows: 1 }), /export_incomplete_rows/);
});

test("shards keep every row in order", () => {
  const rows = Array.from({ length: 23 }, (_, index) => row(index));
  const shards = shardRows(rows);
  assert.equal(shards.length, 11);
  assert.deepEqual(shards.flat(), rows);
});

test("a successful export replaces the snapshot and its capture time", async () => {
  const dataDir = await committedCopy(1000);
  const fresh = Array.from({ length: 1200 }, (_, index) => row(index, { title: "Fresh Intern" }));
  const result = await runExport({ env: { VERCEL_ENV: "production" }, dataDir, fetchImpl: repository(fresh).fetchImpl, now: NOW });
  assert.equal(result.status, "written");
  const snapshot = await readSnapshot(dataDir);
  assert.equal(snapshot.rows.length, 1200);
  assert.equal(snapshot.rows[0].title, "Fresh Intern");
  assert.equal(snapshot.capturedAt, "2026-09-28T06:50:00.000Z");
});

test("a failed or implausible export leaves the committed snapshot untouched", async () => {
  for (const [label, fetchImpl] of [
    ["quota restriction", repository([], { status: 402 }).fetchImpl],
    ["collapsed feed", repository(Array.from({ length: 100 }, (_, index) => row(index))).fetchImpl],
  ]) {
    const dataDir = await committedCopy(5000);
    const before = await readSnapshot(dataDir);
    const result = await runExport({ env: { VERCEL_ENV: "production" }, dataDir, fetchImpl, now: NOW });
    assert.equal(result.status, "kept-committed", label);
    assert.deepEqual(await readSnapshot(dataDir), before, label);
  }
  const skipped = await runExport({ env: { VERCEL_ENV: "preview" }, fetchImpl: () => assert.fail("previews must not export") });
  assert.equal(skipped.status, "skipped");
});

test("runtime exports are complete and atomic, ignore older versions and fail safely on eviction", async () => {
  const { publishExport, readExport } = await import("../lib/jobs/scheduled.mjs");
  const cache = new Map();
  const base = "2026-09-28T06:00:00.000Z";
  const batch = { capturedAt: "2026-09-28T07:00:00.000Z", rows: [row(0), row(1)] };
  await publishExport(cache, batch, 2);
  assert.deepEqual(await readExport(cache, base, 2), batch);
  assert.equal(await readExport(cache, batch.capturedAt, 2), null);
  const published = cache.get("published");
  await assert.rejects(publishExport(cache, { ...batch, rows: [row(0)] }, 2), /too_small/);
  await publishExport(cache, { ...batch, capturedAt: base }, 2);
  assert.deepEqual(cache.get("published"), published);
  cache.delete(published.version + "/0");
  assert.equal(await readExport(cache, base, 2), null);
  cache.set(published.version + "/0", "bad");
  assert.equal(await readExport(cache, base, 2), null);
});

test("only a recent token for the production feed workflow may request an export", async () => {
  const { allowRefresh } = await import("../lib/jobs/scheduled.mjs");
  const { generateKeyPair, SignJWT } = await import("jose");
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const repository = "UrielJMendoza/TechInternshipMadeEasy-TIME-";
  const ref = "refs/heads/claude/internship-tracker-app-05orfv";
  const workflow = repository + "/.github/workflows/refresh-feed.yml@" + ref;
  const sign = (extra = {}) => new SignJWT({
    repository, repository_id: "1294237086", repository_owner_id: "184673494",
    workflow_ref: workflow, ref, event_name: "schedule", iss: "https://token.actions.githubusercontent.com",
    aud: "https://timley.dev/api/internal/refresh-feed", ...extra,
  }).setProtectedHeader({ alg: "RS256" }).setIssuedAt().setExpirationTime("2m").sign(privateKey);
  assert.equal(await allowRefresh(await sign(), publicKey), true);
  for (const invalid of [{ repository_id: "1" }, { ref: "refs/heads/other" }, { event_name: "pull_request" },
    { workflow_ref: "other" }, { job_workflow_ref: "other" }, { aud: "other" }, { iss: "other" }]) {
    assert.equal(await allowRefresh(await sign(invalid), publicKey), false);
  }
  assert.equal(await allowRefresh("invalid", publicKey), false);
});
