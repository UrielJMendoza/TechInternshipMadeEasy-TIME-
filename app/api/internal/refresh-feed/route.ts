import { scheduledFeedCache, BUNDLED_FALLBACK_ROWS } from "@/lib/jobs/fallback-data";
import { allowRefresh, publishExport } from "@/lib/jobs/scheduled.mjs";
import { fetchPublicRows, supabaseTarget } from "@/lib/jobs/public-export.mjs";

export const maxDuration = 180;

export async function POST(request: Request) {
  const bearer = /^Bearer ([\w.-]+)$/.exec(request.headers.get("authorization") ?? "");
  if (process.env.VERCEL_ENV !== "production" || !bearer || !await allowRefresh(bearer[1])) {
    return new Response(null, { status: 403 });
  }
  try {
    const cache = await scheduledFeedCache();
    // The capture includes a 15 minute overlap. Limit duplicate runner retries.
    const last = await cache.get("published") as { capturedAt?: string } | undefined;
    if (last?.capturedAt && Date.now() - Date.parse(last.capturedAt) < 30 * 60_000) {
      return Response.json({ status: "already refreshed" });
    }
    const snapshot = await fetchPublicRows(supabaseTarget(process.env));
    await publishExport(cache, snapshot, Math.max(500, Math.floor(BUNDLED_FALLBACK_ROWS.length * .45)));
    return Response.json({ status: "published", rows: snapshot.rows.length, capturedAt: snapshot.capturedAt });
  } catch {
    return Response.json({ error: "Keeping the previous snapshot" }, { status: 503 });
  }
}
