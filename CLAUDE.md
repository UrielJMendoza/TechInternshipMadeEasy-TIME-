# Timley: notes for Claude

Read `README.md` and `docs/operations.md` first. This file records the owner's standing instructions and lessons that are easy to relearn the hard way.

## Owner's standing instructions

- **Auto-merge is authorized.** When a change is verified, open a pull request from the working branch into `claude/internship-tracker-app-05orfv` and merge it (squash) without waiting for the owner. That branch is the production branch; Vercel deploys every push to it. "Verified" means lint, typecheck, `npm test`, green CI, and a READY Vercel preview for the exact commit. After merging, confirm the production deployment is READY and the live site works.
- **Keep improving on a loop.** A routine runs every 4 hours ("Timley: improve every 4 hours"). Each run checks CI, the latest Vercel production deployment, Supabase API logs (watch for HTTP 402) and `/api/health/jobs`, fixes anything broken, then makes the site better: security, SEO, performance, accessibility and reliability.
- **Recent jobs matter most.** The public feed only shows listings from the last 90 days (`RETENTION_DAYS`). Old rows are hidden, not deleted.
- **Supabase is on the Pro plan** (since 2026-09-28). Egress is still metered, so keep reads bounded: bundled snapshot per production build, incremental syncs, and the `MAX_ROWS_PER_SYNC` budget. Never reintroduce a whole-table read per request or per refresh.

## Lessons

- Never add a root `middleware.ts`. With `framework: null`, Vercel builds it as a separate Edge function that cannot resolve app imports, and **every deployment fails** while CI stays green. Page middleware lives in `proxy.ts`. A test enforces this.
- CI passing is not enough: check the Vercel deployment state for the pushed commit.
- `tests/live-jobs.test.mjs` loads `lib/jobs/live.ts` with `stripTypeScriptTypes`. Use only erasable TypeScript there (no parameter properties or enums), and add any new import to the test's import rewrites.
- Supabase 402 means the organization hit a plan quota. The site keeps serving the bundled snapshot, and `/api/health/jobs` reports `lastFailureCode`.
- Vercel 402 with `x-vercel-error: DEPLOYMENT_DISABLED` means the account used up a plan allowance, and every site on it is offline. It happened on December 19, 2026, with Timley's feed refresh the likely main cause. See "Vercel CPU and shared caching" in `docs/operations.md` before changing the refresh path, cache headers or job links.
- Never edit a feed row or mapped job in place. `lib/jobs/live.ts` and `lib/jobs/index.ts` reuse work by object identity, so an in-place edit would keep serving the old result.
- Deploy the importer through the `Deploy ingest function` workflow, not by pasting files into a deploy tool: the source is about 170 KB across 24 files. Merging an importer change to production runs it automatically.

## Checks

`npm run lint`, `npm run typecheck`, `npm test`, then `TIMLEY_USE_DEMO_JOBS=true npm run build:vercel` and `NODE_ENV=test TIMLEY_USE_DEMO_JOBS=true TIMLEY_TEST_ARTIFACT=vercel node --test tests/rendered-html.test.mjs`.

## Pending owner setup

- The scheduled feed export uses GitHub Actions OIDC by default. An optional production deploy hook in `VERCEL_DEPLOY_HOOK_URL` switches the workflow to full rebuilds.
- Supabase personal access token, saved as the GitHub secret `SUPABASE_ACCESS_TOKEN`. Until then the importer cannot be deployed from CI, and the Simplify CPU fix (merged in #16) is not live: Simplify has not imported since 2026-09-11. Once the secret exists, run `Deploy ingest function` by hand.
