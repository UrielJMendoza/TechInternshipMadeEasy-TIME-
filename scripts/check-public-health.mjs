import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const expectedSources = ['ashby:notion', 'gh:tenstorrentuniversity', 'lever:hermeus', 'northwesternfintech', 'simplify', 'speedyapply', 'vanshb03', 'zapplyjobs', 'zshah101'];

export function validatePublicHealth(health, now = Date.now()) {
  if (health?.ok !== true || health.status !== 'healthy' || !['live', 'partial', 'deferred'].includes(health.mode)) throw new Error('The website is not serving a healthy live feed.');
  if (health.ingestion?.healthy !== true || !Array.isArray(health.ingestion.sources)) throw new Error('Source health is unavailable or degraded.');
  for (const name of expectedSources) {
    const source = health.ingestion.sources.find(item => item.source === name);
    const checked = Date.parse(source?.lastSuccessAt);
    if (source?.healthy !== true || !Number.isFinite(checked) || now - checked > 15 * 60 * 60 * 1000 || checked > now + 60 * 1000) {
      throw new Error(`Source ${name} has no recent successful refresh.`);
    }
  }
  if (!Number.isInteger(health.counts?.canonicalJobs) || health.counts.canonicalJobs < 1 || !Number.isInteger(health.counts.activeJobs) || health.counts.activeJobs < 1) throw new Error('The public feed is empty or its counts are invalid.');
  if (health.counts.invalidRows !== 0 || health.counts.duplicateDeltaIds !== 0) throw new Error('The feed contains invalid rows or repeated delta IDs.');
  return { canonicalJobs: health.counts.canonicalJobs, activeJobs: health.counts.activeJobs, healthySources: health.ingestion.sources.length };
}

const STALE_DATA_MS = 12 * 60 * 60 * 1000;
const STALE_SOURCE_MS = 24 * 60 * 60 * 1000;

function isoOrNull(value) {
  const parsed = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/**
 * Say why the feed is stale enough to tell the owner, or return null. Only
 * lasting problems count (bundled data over 12 hours old, or a source with no
 * successful import for a day), so a single failed probe never raises an alert.
 * The text uses only fixed wording, known source names and ISO dates.
 */
export function staleReason(health, now = Date.now()) {
  const reasons = [];
  const captured = isoOrNull(health?.fallbackCapturedAt);
  if (captured && now - Date.parse(captured) > STALE_DATA_MS) {
    reasons.push(`Visitors are seeing bundled data captured ${captured}. Check that the VERCEL_DEPLOY_HOOK_URL secret is set and the Refresh bundled feed workflow is rebuilding production.`);
  }
  const sources = Array.isArray(health?.ingestion?.sources) ? health.ingestion.sources : [];
  for (const name of expectedSources) {
    const source = sources.find(item => item?.source === name);
    if (!source) continue;
    const last = isoOrNull(source.lastSuccessAt);
    if (!last) reasons.push(`Source ${name} has never imported successfully.`);
    else if (now - Date.parse(last) > STALE_SOURCE_MS) reasons.push(`Source ${name} has not imported since ${last}.`);
  }
  return reasons.length ? reasons.join('\n') : null;
}

function writeOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (!file) return;
  appendFileSync(file, `${name}<<TIMLEY_EOF\n${value}\nTIMLEY_EOF\n`);
}

/** Explain a degraded response from its sanitized failure code, if any. */
export function describeUnhealthy(health) {
  const code = typeof health?.lastFailureCode === 'string' && /^[a-z0-9_]{1,80}$/.test(health.lastFailureCode) ? health.lastFailureCode : null;
  const captured = typeof health?.fallbackCapturedAt === 'string' && !Number.isNaN(Date.parse(health.fallbackCapturedAt)) ? new Date(health.fallbackCapturedAt).toISOString() : null;
  const parts = [];
  if (code) parts.push(`Live feed failure: ${code}.`);
  if (code === 'upstream_http_402') parts.push('Supabase restricted the project, usually because the organization exceeded its plan quota; check Supabase billing and usage.');
  if (captured) parts.push(`Visitors are seeing bundled data captured ${captured}.`);
  return parts.join(' ');
}

async function main() {
  let stale = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch('https://timley.dev/api/health/jobs', { signal: AbortSignal.timeout(30000), headers: { accept: 'application/json' }, redirect: 'error' });
      const health = await response.json().catch(() => null);
      if (health) stale = staleReason(health);
      if (!response.ok) throw new Error(`Health route returned HTTP ${response.status}. ${describeUnhealthy(health)}`.trim());
      const summary = validatePublicHealth(health);
      console.log(JSON.stringify({ checkedAt: new Date().toISOString(), ...summary }));
      return;
    } catch (error) {
      console.error(`Health check ${attempt}/3: ${error instanceof Error ? error.message : 'Request failed'}`);
      if (attempt === 3) { process.exitCode = 1; if (stale) writeOutput('stale_reason', stale); return; }
      await new Promise(resolve => setTimeout(resolve, 15000));
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
