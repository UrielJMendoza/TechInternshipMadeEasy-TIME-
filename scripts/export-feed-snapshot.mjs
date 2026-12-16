/**
 * Export the public job feed into the bundled snapshot before a production
 * build. Visitors then read jobs from the deployment itself, so cold starts
 * cost Supabase nothing; the live reader only fetches rows changed since
 * this export, within its budget. One export reads each current listing once.
 *
 * The build never fails because of this step. When the export is skipped,
 * unreachable or implausible, the committed snapshot is used unchanged.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import { fetchPublicRows, shardRows, shouldExport, supabaseTarget, validateRows, SHARD_COUNT } from '../lib/jobs/public-export.mjs';
export * from '../lib/jobs/public-export.mjs';
const DATA_DIR = new URL('../data/fallback/', import.meta.url);

async function committedRowCount(dataDir) {
  let total = 0;
  for (let index = 0; index < SHARD_COUNT; index += 1) {
    const file = new URL(`jobs-${String(index).padStart(2, '0')}.json`, dataDir);
    total += JSON.parse(await readFile(file, 'utf8')).length;
  }
  return total;
}

export async function writeSnapshot({ rows, capturedAt }, dataDir = DATA_DIR) {
  const shards = shardRows(rows);
  await Promise.all(shards.map((shard, index) =>
    writeFile(new URL(`jobs-${String(index).padStart(2, '0')}.json`, dataDir), JSON.stringify(shard)),
  ));
  await writeFile(new URL('captured-at.json', dataDir), `${JSON.stringify({ capturedAt })}\n`);
}

/** Returns what happened; never throws, so a build is never blocked. */
export async function runExport({ env = process.env, dataDir = DATA_DIR, fetchImpl = fetch, now = Date.now(), sleep } = {}) {
  if (!shouldExport(env)) return { status: 'skipped' };
  try {
    const exported = await fetchPublicRows({ ...supabaseTarget(env), now, fetchImpl, sleep });
    // Seasons shrink the market, so only an implausibly small feed is refused.
    const minimumRows = Math.max(500, Math.floor((await committedRowCount(dataDir)) * 0.3));
    validateRows(exported.rows, { minimumRows });
    await writeSnapshot(exported, dataDir);
    return { status: 'written', rows: exported.rows.length, capturedAt: exported.capturedAt };
  } catch (error) {
    const code = error instanceof Error && /^[a-z0-9_]{1,80}$/.test(error.message) ? error.message : 'export_failed';
    return { status: 'kept-committed', reason: code };
  }
}

async function main() {
  const result = await runExport();
  if (result.status === 'kept-committed') {
    console.warn(`Feed export failed (${result.reason}); building with the committed snapshot.`);
  } else {
    console.log(JSON.stringify({ event: 'feed_export', ...result }));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
