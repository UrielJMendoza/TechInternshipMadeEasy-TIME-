import assert from 'node:assert/strict';
import test from 'node:test';
import { describeUnhealthy, staleReason, validatePublicHealth } from '../scripts/check-public-health.mjs';

const now = Date.parse('2026-09-05T06:00:00Z');
const healthy = () => ({ ok: true, status: 'healthy', mode: 'live', counts: { canonicalJobs: 100, activeJobs: 100, invalidRows: 0, duplicateDeltaIds: 0 }, ingestion: { healthy: true, sources: ['ashby:notion', 'gh:tenstorrentuniversity', 'lever:hermeus', 'northwesternfintech', 'simplify', 'speedyapply', 'vanshb03', 'zapplyjobs', 'zshah101'].map(source => ({ source, healthy: true, lastSuccessAt: '2026-09-05T00:45:00Z' })) } });

test('monitor accepts a live feed with all nine fresh sources', () => {
  assert.deepEqual(validatePublicHealth(healthy(), now), { canonicalJobs: 100, activeJobs: 100, healthySources: 9 });
});
test('monitor accepts recent data served while an over-budget sync is deferred', () => {
  assert.equal(validatePublicHealth({ ...healthy(), mode: 'deferred' }, now).canonicalJobs, 100);
});
test('monitor rejects fallback data even when cached jobs remain available', () => {
  assert.throws(() => validatePublicHealth({ ...healthy(), mode: 'fallback' }, now), /live feed/);
});
test('monitor rejects stale or missing sources despite a successful HTTP response', () => {
  const stale = healthy(); stale.ingestion.sources[0].lastSuccessAt = '2026-09-04T00:00:00Z';
  assert.throws(() => validatePublicHealth(stale, now), /recent successful refresh/);
  const missing = healthy(); missing.ingestion.sources.pop();
  assert.throws(() => validatePublicHealth(missing, now), /recent successful refresh/);
});
test('monitor rejects empty feeds and invalid or repeated feed rows', () => {
  for (const change of [{canonicalJobs: 0}, {activeJobs: 0}, {invalidRows: 1}, {duplicateDeltaIds: 1}]) {
    const data = healthy(); Object.assign(data.counts, change);
    assert.throws(() => validatePublicHealth(data, now));
  }
});
test('monitor explains a quota restriction and ignores unsafe failure text', () => {
  assert.equal(
    describeUnhealthy({ lastFailureCode: 'upstream_http_402', fallbackCapturedAt: '2026-08-31T22:15:17.000Z' }),
    'Live feed failure: upstream_http_402. Supabase restricted the project, usually because the organization exceeded its plan quota; check Supabase billing and usage. Visitors are seeing bundled data captured 2026-08-31T22:15:17.000Z.',
  );
  assert.equal(describeUnhealthy({ lastFailureCode: 'upstream_timeout' }), 'Live feed failure: upstream_timeout.');
  assert.equal(describeUnhealthy({ lastFailureCode: '::error::injected\nline', fallbackCapturedAt: 'not a date' }), '');
  assert.equal(describeUnhealthy(null), '');
});
test('monitor accepts new discoveries served on top of a recent bundle', () => {
  assert.equal(validatePublicHealth({ ...healthy(), mode: 'partial' }, now).canonicalJobs, 100);
});
test('stale alert waits for lasting problems', () => {
  assert.equal(staleReason(healthy(), now), null);
  assert.equal(staleReason({ ...healthy(), fallbackCapturedAt: '2026-09-05T00:00:00Z' }, now), null, 'six hours old is not stale yet');
  assert.equal(staleReason(null, now), null);
});
test('stale alert names an old bundle and sources that stopped importing', () => {
  const data = { ...healthy(), fallbackCapturedAt: '2026-09-01T04:46:02.401Z' };
  data.ingestion.sources[4].lastSuccessAt = '2026-08-01T06:15:05Z';
  data.ingestion.sources[5].lastSuccessAt = 'not a date';
  data.ingestion.sources.push({ source: '::error::injected', lastSuccessAt: '2020-01-01T00:00:00Z' });
  assert.equal(
    staleReason(data, now),
    'Visitors are seeing bundled data captured 2026-09-01T04:46:02.401Z. Check that the VERCEL_DEPLOY_HOOK_URL secret is set and the Refresh bundled feed workflow is rebuilding production.\n' +
    'Source simplify has not imported since 2026-08-01T06:15:05.000Z.\n' +
    'Source speedyapply has never imported successfully.',
  );
});
