# Timley

A free internship and new-graduate job feed at [timley.dev](https://timley.dev). Visitors apply on employer websites. Accounts are optional. Members can back up bookmarks and searches. Application statuses, notes and the optional application profile stay in the browser.

## Architecture

- React 19 and Vinext provide the application and server routes.
- Vite/Nitro builds the Vercel artifact with `npm run build:vercel`; `vercel.json` defines the build and response headers.
- Supabase Postgres stores source observations, job facts, evidence receipts, aliases and private reports. Row-level security protects private operations.
- The `ingest` Edge Function refreshes six community lists and three configured employer boards. `enrich-employer-evidence` checks bounded public employer data using a private queue.
- Public job routes return public job data only. Ingestion and enrichment use server-side custom authorization; privileged keys never belong in client environment variables. `lib/supabase/public-config.ts` refuses secret and service-role keys even if one is misconfigured.
- Production builds bundle a fresh 90-day snapshot. A scheduled workflow updates the public copy after imports. The live reader checks for changes within a per-sync budget. See [operations](docs/operations.md#supabase-egress-and-quota-restrictions).
- The [pay guide](https://timley.dev/pay) compares posted starting pay separately by period and role level. Try `/jobs?level=internship&pay=hour-25&sort=pay` or `/jobs?pay=year-90000`. Pay filters also work in saved searches, the inbox and RSS. Estimates use only published amounts or rates entered into the calculator.
- `proxy.ts` issues a CSP nonce for each page render and sets the shared cache policy (not `middleware.ts`, which Vercel would build as a separate Edge function); `vercel.json` sets HSTS and related response headers. State-changing API routes reject cross-site requests and require a JSON body.
- Pages publish canonical URLs, share cards, a web app manifest and escaped JSON-LD (`lib/seo/structured-data.ts`). `JobPosting` markup is emitted only when the page shows a verified employer description and an unambiguous US location; other listings get breadcrumbs only, so the site never publishes job markup that search-engine policies would reject.

## Search and navigation

Home and All jobs share job title, company and location suggestions. Focusing a field loads one bounded public directory from `/api/jobs/suggestions` with no query or referrer. Matching runs locally as the student types. Arrow keys and Enter select a suggestion, Escape closes it, and an ordinary search still works if suggestions are unavailable. Switching role level keeps edits to the current form. Searches with no results can show up to three alternative filters and the matching counts from the same snapshot. These suggestions keep visa and source constraints in place.

On small screens, the bottom bar connects Home, All jobs, For you, My jobs and Inbox. The Tools menu offers résumé matching, autofill and interview practice. The My jobs count comes from the existing browser tracker. No new personal data is stored.

Results are grouped by employer, with one line per role. An employer's fourth and later roles start folded, and every role is still in the page.

`lib/jobs/listing-text.ts` tidies the text that sources supply, so one place, employer or pay rate always reads the same way. It never adds a fact. The importer writes `onsite` whenever a source says nothing, so the site shows a work style only when the employer, title or location names one. A list's redirect link joins the employer's own listing when exactly one has the same employer, role, level and place. Public job IDs are based on the text as supplied, so changes to these rules keep existing links working.

## Accounts and daily picks

At `/today` students can choose a role type, field, keyword, location and remote filter. The page limits each review to five jobs, avoids repeated employers when possible and skips existing saves. Skips expire on the next local calendar day. Accounts sync these filters. At `/account`, choose a username and password or a passkey. Keep the one-time password recovery code safe. Each sign-in method creates its own account. Guests can use the full search and tracker.

The same-origin `/api/matches` and `/api/account` routes keep the opaque session in a secure HTTP-only cookie. The matches Edge Function verifies WebAuthn for `https://timley.dev` and stores public credentials, counters, preferences and hashed sessions in dedicated tables. See [operations](docs/operations.md#daily-picks) for deployment and verification.

## New since your last check

The inbox at `/inbox` combines every saved search. It lists the roles Timley discovered since the student last marked it reviewed, newest discovery first, and suggests three to open first. Those three prefer roles likely to be open, roles matching more searches and different employers. First-time users pick a starting point (24 hours, 3 or 7 days). After a longer break the window is capped at 7 days. Each row explains which searches it matched. Duplicates across searches and ID aliases merge, and roles already in My jobs, dismissed or reviewed are hidden. Save, Dismiss, Undo and restoring a dismissed role all work.

Only discovery time (`firstSeenAt`) and the job ID decide what is new, so a corrected posting date never resurfaces a role. Checkpoints store the server's "data through" time, never the device clock. They move only when the student presses **Mark reviewed** after every page of that search loaded from current data. Page loads, partial or canceled loads, offline responses, failed requests and stale fallback data leave them alone. Each check re-reads 48 hours before the checkpoint so rows that reach the feed late still appear. `GET /api/jobs/new` reads the same bounded snapshot as `/api/jobs`, with at most 4 pages of 60 per search and 3 requests at a time. Inbox state lives under `timley:inbox:v1` in the browser and is never synced. See the [paid alerts experiment plan](docs/inbox-alerts-experiment.md).

## Résumé match

At [Résumé match](https://timley.dev/resume-match), paste an employer description and résumé or open the tool from a listing. Timley preloads available public text from the listing ID. Check the employer page for missing details. The browser compares whole terms, shows the supporting lines and prepares editable examples and interview prompts. The text file export contains the selected examples and notes. A skill mention is a prompt to check the source wording, never a prediction of hiring success.

Only a deliberate opt-in saves the résumé on the device. Choose **Forget saved résumé** to remove that copy. No text goes to a model, API or passkey account. An optional post-download [price survey](docs/operations.md#application-prep-price-research) sends only a fixed choice. Future feature briefs are available for [Gemini 4 Neon](docs/prompts/gemini-4-neon.md) and [Opus 5.5](docs/prompts/opus-5-5.md).

## Interview practice room

At [Interview practice](https://timley.dev/practice), from **My jobs** (`/saved`), or directly beside the interview questions in **Résumé match**, students can practice three behavioral questions one at a time using a Situation, Task, Action and Result (STAR) outline. Questions tie to a shared skill, a concrete project (reusing the student’s chosen example when coming from an application brief), and a trade-off or learning gap, with blank-state paths for career fairs, class projects, volunteering and personal projects.

The room is text-only (no camera or microphone permission), offers an optional elapsed-time 90-second timer or untimed mode, never erases drafts on timeout, gives one transparent suggestion based on missing or under-specified STAR sections without numeric hiring scores, and compares first and revised versions side by side on desktop and stacked on mobile. Drafts stay in memory unless the student opts in to remember them on the device, with clear and delete controls and plain-text copy/download export. Private text never enters URLs, referrers, requests or analytics.

## Application tracker

**My jobs** at `/saved` combines public listings and jobs added by hand. Opening an employer site never marks a job as applied. Students confirm the application themselves, then can correct the date, adjust the stage, search notes or download a calendar reminder. Only public listing IDs are sent to the refresh API. Tracker data stays in the current browser and clearing site data removes it. The CSV export includes all tracked jobs and omits private notes unless selected.

To check the workflow, open a listing, dismiss the confirmation and verify that the tracker is unchanged. Confirm a second time with **Yes, I applied**, add a job without a URL, set follow-ups and reload. Check stage and note searches, both CSV options and the calendar file. Use a test page for the employer and fictional data for notes.

## Application autofill

The profile editor at `/autofill` uses a separate local storage key. Individual copy buttons work without an extension. The desktop Chrome extension under `extension/` reads that key from an open Timley tab in the same window. The package runs only when opened, requests temporary active-tab access and persistent access only to `https://timley.dev/*`, and has no background script. Filling never submits. The separate review and confirmation steps can activate a single visible Submit application button on a matching same-origin POST form. A destination can read a value immediately after it is filled.

The build and dev scripts generate `public/timley-autofill.zip` from an explicit file list. To test a local package, run `node scripts/package-autofill.mjs`, unzip it and load the resulting folder as an unpacked extension. Save fictional details on the production profile page. Open a separate test HTTPS form, review the origin and fields, deselect a value and fill. Check that only selected empty inputs changed. Confirm that clearing the profile removes it from the next review. Managed browsers may prohibit unpacked extensions.

## Development and verification

Use Node 22.16 or a compatible supported Node release, then `npm ci` and `npm run dev`. The public Supabase reader has a publishable-key default; optional overrides are `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. This key does not grant private database access. Never substitute a service-role key.

- `npm run typecheck` and `npm run lint`
- `npm test`: build the demo artifact and run domain, live-reader, rendered-page, request-bound and health-monitor checks
- `TIMLEY_USE_DEMO_JOBS=true npm run build:vercel`, then `NODE_ENV=test TIMLEY_USE_DEMO_JOBS=true TIMLEY_TEST_ARTIFACT=vercel node --test tests/rendered-html.test.mjs`
- `deno test --allow-env --allow-read --config supabase/functions/ingest/deno.json --node-modules-dir=none supabase/functions/ingest/ingest.test.ts supabase/functions/ingest/evidence.test.ts supabase/functions/ingest/simplify.test.ts`
- `npm audit --audit-level=high`

CI runs these checks on pushes and pull requests. Production ignores the demo-data flag. Public health must confirm both the live feed and all configured source updates; cached fallback listings are explicitly degraded.

## Operations and release

See [operations and recovery](docs/operations.md) before changing ingestion schedules or applying migrations. Both refresh schedules were approved and applied on September 5, 2026. Match the connected migration history before applying local files; management-API timestamps can differ from source filenames.

The Git-connected Vercel project creates a preview for repair branches. Promote only the exact reviewed release after its checks pass. Keep database changes additive and preserve the preceding deployment and data manifests for recovery.
