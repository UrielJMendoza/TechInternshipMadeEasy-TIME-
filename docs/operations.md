# Timley operations and recovery

Browsing and tracking work without an account. Application statuses, private notes, custom jobs and autofill remain in the visitor’s browser. Members can explicitly back up up to 100 public listing IDs and 12 search filters. Restoring adds missing items to this browser, where they remain after logout. Refresh requests send listing IDs only, never notes or application statuses.

## Reviewing reports

Use the existing Timley Supabase project's authenticated SQL editor or a trusted server with its service role. Anonymous visitors cannot read reports, resolve reports, or access the resolution audit.

Review the private queue with:

```sql
select r.id,r.created_at,r.kind,r.details,j.company,j.title,j.primary_apply_url
from public.job_reports r join public.jobs j on j.id=r.job_id
where r.status='open' order by r.created_at;
```

Check the employer source, correct the affected field or source mapping if justified, then call `public.resolve_job_report(report_id, 'resolved', reviewer_name, evidence_and_correction)`. Use `dismissed` with a reason when a report cannot be substantiated. This operation records the previous status, reviewer, explanation and time in `app_meta.job_report_resolutions`; it does not silently modify jobs. Repeated resolution attempts are rejected. Only authenticated project maintainers/service credentials can perform it. Reports are not automatically treated as facts.

Intake accepts at most five reports per browser token per day, 25 per listing per day and 500 total per hour. The database enforces these limits, including direct requests that bypass the website. Browser tokens can be replaced, so the listing and total limits provide additional bounds. The website independently limits request bodies to 4 KiB even without a declared length. Existing unique constraints make repeated reports idempotent. The resolution and quota tests ran in rolled-back transactions; no test reports remain in production.

## Ingestion and evidence

`public.public_ingest_health()` reports safe per-source freshness without exposing credentials. The website's `/api/health/jobs` requires both a live feed and healthy source updates; cached fallback data does not count as healthy ingestion. Expired ingestion leases are reaped every five minutes.

The importer uses custom authorization against the existing Vault credential. Keep that credential and privileged service credentials out of browser bundles and Git. Source quarantine and two-miss deactivation rules remain in place. Inspect `ingest_runs`, `ingest_source_runs` and the corresponding HTTP response; successful request queuing alone does not establish successful ingestion.

The employer evidence worker reads bounded public ATS responses. An inaccessible or unsupported source remains unknown; one failed request does not close a listing. Evidence is tied to the application URL and expires after 14 days for displayed confirmations. A database trigger protects verified title, pay and sponsorship facts from weaker imported values while the receipt is valid.

## Supabase egress and quota restrictions

The organization moved from the free plan to Supabase Pro on September 28, 2026. Pro includes far more egress, but usage is still metered. When an organization exceeds a plan quota, Supabase answers every API request with HTTP 402, which also stops the scheduled imports. The website then serves the bundled snapshot. `/api/health/jobs` reports the cause as `lastFailureCode` (for example `upstream_http_402`), and the `Public feed health` workflow prints it. Check Supabase billing and usage first when you see it.

In September 2026 the website itself caused this. Each import rewrites `updated_at` on every listing it sees, so "rows changed since the bundle" is effectively the whole table: about 9,600 rows, 13 MB of JSON and roughly 2 MB compressed. Every warm serverless instance re-read all of it every five minutes, about 17 GB a month per instance against the free plan's 5 GB. Requests have returned 402 since mid-September, and the last database update was September 12.

The reader now keeps each instance's delta rows in memory. After one full read, a warm instance only requests rows whose `updated_at` is later than its previous read minus a 15-minute overlap, then merges them by ID. The overlap covers transactions that commit after a later read, because Postgres stamps `now()` at transaction start. A complete re-read every six hours guards against anything missed. Between imports an incremental read is usually empty or a few employer-evidence rows. `sync.mode` and `sync.fetchedRows` in the health response show which path ran.

### How the feed stays inside the quota

1. **Snapshot built into every production deployment.** `npm run build:vercel` first runs `scripts/export-feed-snapshot.mjs`. On production builds it reads the active listings of the last 90 days once (about 6,200 rows, roughly 10 MB of JSON and 1.5 MB compressed) and writes them over `data/fallback/`. Visitors and cold starts read jobs from the deployment, so they cost Supabase nothing. It reads 250-row pages and retries a page up to four times on a statement timeout, other 5xx, 408, 429 or a network error (waits of 2, 4 and 8 s); quota (402) and other client errors are not retried. A failed, incomplete or implausibly small export never fails the build: it keeps the committed snapshot and prints why. Previews and CI skip the export; set `TIMLEY_EXPORT_FEED=true` to force it, or `false` to disable it.
2. **A scheduled export after imports.** The `Refresh bundled feed` workflow runs at 01:05, 07:05, 13:05 and 19:05 UTC. Without a deploy hook it uses a short-lived GitHub Actions OIDC token to request a server-side export via `POST /api/internal/refresh-feed`. Only the production branch's scheduled or manually dispatched workflow is accepted. The production function reads the same public columns as the build, validates the count and IDs, and writes compressed, versioned chunks to regional Vercel Runtime Cache. It reads each chunk back before publishing the version pointer. A live sync can then switch to the newer verified copy after checking its digest and feed health. Eviction or an unavailable cache leaves the last good snapshot or deployment bundle available.
3. **A per-sync budget.** Before reading rows, the site counts pending changes with a one-ID query. Above 2,500 rows (`MAX_ROWS_PER_SYNC`) it transfers nothing. It keeps serving its current data and checks again five minutes later. The health route reports this as `mode: "deferred"` with `pendingRows`. It stays healthy while the served data is under 26 hours old, which covers import windows before the scheduled export lands. It turns degraded after that, which usually means the scheduled export or deployment needs attention.
4. **Incremental reads.** Warm instances fetch only rows changed since their previous read, as described above.
5. **A 90-day window.** A listing leaves the public feed, sitemap and export once its first observation or its posting date is more than 90 days old (`RETENTION_DAYS`). Rows stay in the database; nothing is deleted.

To verify the schedule, run `Refresh bundled feed` on `claude/internship-tracker-app-05orfv` and look for `published` or `already refreshed` in the logs. Check `/api/health/jobs` after the next five-minute sync. A 403 indicates a rejected workflow identity or a nonproduction environment. A 503 means the export or cache publication failed. A production rebuild also refreshes the bundle. Setting the optional GitHub Actions secret `VERCEL_DEPLOY_HOOK_URL` to a production-branch Vercel deploy hook selects that rebuild path instead of the runtime publication.

The home page, search results and pay guide check for newer public data every five minutes while visible and online. A preview, pending application prompt or expanded results can delay updates. The displayed time refers to the snapshot, which may predate the most recent check. Search URLs support `pay=listed`, `pay=hour`, `pay=year` and whole-dollar lower bounds like `pay=hour-25` or `pay=year-75000`. Only a specific period supports `sort=pay`. Alerts and the inbox retain discovery order.

Budget: 4 exports a day at about 1.5 MB is roughly 0.2 GB a month. Incremental reads between rebuilds are usually a few hundred employer-evidence rows. A worst-case sync is capped at about 0.6 MB. Health checks and alias lookups are a few hundred bytes each.

## Vercel CPU and shared caching

The website went offline on December 19, 2026, when the hosting account ran out of Fluid Active CPU. A paused account answers every request with HTTP 402 and `x-vercel-error: DEPLOYMENT_DISABLED`. It returns when the usage period resets or the plan changes; check Usage and Billing in the Vercel dashboard. The health workflow names this cause in its log.

The allowance is shared by every project on the account. Measurements of Timley's code found three costs large enough to explain most of it, and each now has a guard:

1. **Rebuilding every listing on every refresh.** Each warm instance re-mapped and re-deduplicated the full feed every five minutes, about 0.6 s of CPU on a desktop, even when nothing had changed. That is roughly 150 CPU minutes a month for one busy instance, before any page is served. `lib/jobs/live.ts` now keeps work derived from a row for as long as that row object lives, so a refresh costs about 0.02 s, or about 5 CPU minutes a month. This depends on rows never being edited in place. A test fails if a refresh rebuilds unchanged listings.
2. **Public responses the CDN could not store.** Vercel caches a function response only when a shared cache header asks for it and `Cache-Control` has no `no-store`. `lib/http/cache-policy.ts` sends that rule in `Vercel-CDN-Cache-Control`, so browsers never reopen an old page. It holds the policies for public pages, the jobs API, RSS and the sitemap. Personal pages and account routes are never listed there. A cached page can be up to 65 minutes old after a quiet period; it checks for newer listings as soon as it opens.
3. **Endless addresses for crawlers.** Job links carried `?returnTo=`, so each job had a separate address for every page and card that linked to it. The return path now travels in the URL fragment, old links redirect, and `robots.txt` excludes filter combinations.

A cold start still prepares every listing once, about 0.75 s of CPU on a desktop, so avoid waking the server without a reason. The export drops unverified employer checks and unused columns because every cold start parses it, and the health check runs every three hours instead of hourly.

After a release, request a public page twice and check that `x-vercel-cache` changes from `MISS` to `HIT`.

## Recovery

The original local checkout is preserved. The isolated repair branch contains the replacement code. The preceding website deployment is `dpl_HR59L5MbyuiHQLeVR7a9D9koSjNC`; preserve it until the replacement passes live verification. A website rollback must remain compatible with additive database fields. Do not delete reports, observations or evidence to undo a presentation change.

The deployed importer v19 source and the pre-change ingestion SQL are backed up in the task's working area. If an importer release fails, restore its prior Edge source and matching expected-code checksum together. If only a source fails, retain the other successful sources and investigate its parser/quarantine record. Do not force a failed snapshot through deactivation safeguards.

The staggered community schedule and employer verification schedule were explicitly approved and applied on September 5, 2026. Community sources run individually at minutes 15, 20, 25, 30, 35 and 40 of 06:00 and 18:00 UTC. Official boards retain their existing schedule.

## Recurring checks and identities

The `Public feed health` GitHub workflow runs every three hours at minute 53. It retries a failing public health request three times and then fails visibly in Actions. GitHub notification delivery follows the repository owner's Actions notification settings; no separate email or chat recipient is configured. It uses no secrets and performs no data writes. Counts are logged on success. Existing source quarantine and deactivation safeguards remain the protection against a sudden feed collapse.

Run `node scripts/reconcile-job-identities.mjs` for a read-only current-feed manifest. It records source membership, old public aliases and ambiguous aliases needing review. `--apply` requires a trusted server's `SUPABASE_SERVICE_ROLE_KEY` and records batches of at most 100 groups; do not pass that key to the client. Rerun after identity-rule changes and review collisions before applying. The registry retains historical membership; routine feed updates continue to use current application identity rules.

The employer queue allows at most six distinct canonical jobs per invocation and skips groups checked in the preceding 24 hours. A verified receipt is valid for displayed confirmations for 14 days. Explicit mandatory professional experience can exclude a role only when the employer evidence provides no alternative graduate path; ambiguous roles remain visible with an eligibility note.

Applied schedule migrations: `20260905020428_stagger_community_ingestion.sql` and `20260905052620_schedule_employer_verification.sql`. Check the connected database migration history before any CLI push: migrations applied through the management API may have different version timestamps from their source filenames.

The repository's importer checksum is `b23277ff98502497b3dc5ff1eef4f7e9ddb9c207601027915aee00cee6b39a2d`. The employer worker is deployed separately (v3), and its extra files are not imported by the importer entrypoint. Before a future importer deployment, regenerate `manifest.ts` with `node scripts/build-ingest-manifest.mjs`, deploy that exact source, and update the expected code version in the same step. The checksum covers the whole function directory, so adding enrichment-only files also changes it.

**Deploying the importer.** The `Deploy ingest function` workflow does this. It runs when a push to the production branch changes `supabase/functions/ingest/`, and can also be started by hand from the Actions tab. It fails if `manifest.ts` is stale, runs the Deno tests, and deploys with the Supabase CLI (`--no-verify-jwt`, because the handler checks its own Vault credential). It then waits until the function's `x-ingest-code-version` header reports the new checksum, and only then writes that checksum to `app_meta.ingest_settings.expected_ingest_code_version`. It needs the GitHub Actions secret `SUPABASE_ACCESS_TOKEN`, a personal access token from Supabase (Account, then Access Tokens). Without it the workflow runs the checks and warns instead of deploying. To roll back, revert the change on the production branch; the workflow redeploys the previous source.

**Simplify and the Edge CPU limit.** The Simplify lists keep every listing ever published, about 37,000 rows of which ~4,400 are open. Every Simplify run failed from September 11 at 18:15 onward with `WORKER_RESOURCE_LIMIT` ("CPU Time exceeded"): the importer schema-validated every row and recompiled hundreds of location and term regular expressions for each job. The adapter now drops closed and hidden rows before validation, parses one feed at a time, skips postings older than 90 days, and compiles the patterns once. On the real feeds this cut the run from about 1.6 s to 1.07 s of CPU, and the database payload for the same input was byte-identical before the 90-day cutoff was added. If `ingest_source_runs` stops showing Simplify, check `function_logs` for "CPU Time exceeded".

## Daily picks

The `passkey_matches` migration and the `matches` Edge Function are independent of ingestion. Deploy the latter with `supabase functions deploy matches` from the repository root against the linked project. The handler verifies WebAuthn or a server-issued opaque session itself, so its gateway JWT setting is disabled. Keep the service credential in the function runtime. Client roles have no access to the match tables or challenge procedure.

Apply `20261216091500_timley_accounts.sql` after `passkey_matches`. Deploy `supabase functions deploy timley-account --no-verify-jwt` with the local modules in its import graph. The function validates credentials or a hashed session. Keep RPCs and tables accessible only to the service role. Passwords use a unique salt and PBKDF2-SHA256 with 600,000 iterations. A one-time recovery code resets the password, rotates the code and revokes old sessions. No email is collected. Never log authentication payloads, cookies or recovery codes.

Test with a temporary username. Make a backup and restore it in a second browser profile. Verify that a password reset ends prior sessions, then delete the test account. A stale backup version must return 409. A username and a passkey are separate accounts.

A passkey identifies one account. A synced passkey can sign in on another device. There is no email recovery. Sign-out revokes one session. Deleting an account removes the credentials, synced preferences, optional backup and all sessions. Device-local data and the passkey in the password manager remain separate. Allow public key creation and authentication only on the same origin.

For release verification use a temporary browser and a virtual authenticator on the production domain. Create a passkey, save new filters, sign out, sign back in, check the synced filters, and delete that temporary account. Check that cross-origin and unauthenticated updates fail. Never use a real job application to test submission. Use a local form with a prevented submit event and count confirmations.

## New since your last check

`GET /api/jobs/new` takes the shareable job filters plus `since` (a UTC timestamp) or `days` (1 to 7). It returns roles first discovered after that time, up to the snapshot's coverage time. The answer is newest first, with the job ID breaking ties, in pages of 60. Cursors are bound to the filters and snapshot, and a changed snapshot answers 409. The response reports `coveredThrough` (the fallback capture time when a refresh failed), `latestFoundAt` and `freshness`: `current`, `fallback`, or `quiet` when nothing was discovered in 48 hours. The route reads `getPublicJobsSnapshot` only. It adds no database query and no importer change.

The browser keeps checkpoints, reviewed IDs and dismissals under `timley:inbox:v1`. Writes re-read storage first, so a second tab's review survives, and Undo refuses to overwrite a later review from another tab. Damaged storage is repaired and reported. Blocked storage works for the current visit only. To check a release, save two overlapping searches, choose a starting point, dismiss and restore a role, then save one and undo. Mark reviewed, undo that, and reload. Check that a canceled or offline load leaves **Mark reviewed** disabled.

## Application prep price research

After downloading a non-example brief, students can answer one optional question about paying $5 per month for résumé matching and interview prep. The feature is free. There is no checkout, enrollment or payment. Dismissal sends nothing. A local flag suppresses the question after a successful answer or dismissal when browser storage works.

The website accepts a single fixed choice at `POST /api/prep-feedback` with a 64-byte JSON limit, no cookie dependency and a same-origin check. The migration `20261215061840_prep_price_feedback.sql` adds a public write-only RPC backed by a private function with a fixed search path. It stores only hourly totals. Read these with the project's trusted SQL editor.

```sql
select coalesce(sum(interested), 0) as yes,
       coalesce(sum(unsure), 0) as maybe,
       coalesce(sum(free_only), 0) as no
from public.prep_price_feedback
where hour_bucket >= date_trunc('hour', now()) - interval '28 days'
  and hour_bucket < date_trunc('hour', now());
```

These self-selected responses cover the last 672 complete hours. The poll has no unique visitor count. The RPC accepts at most 300 votes per hour across all callers. Repeats and direct API writes are possible. Treat the numbers as a signal for follow-up research. They cannot establish conversion, retention or revenue. If the service is unavailable the student can retry or dismiss. Test the interface with a mocked endpoint and verify successful database writes only inside a rolled-back transaction.
