import { decodeDiscoveryCursor, InvalidCursorError, queryDiscoveredSince } from "@/lib/jobs";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

/**
 * Roles first discovered after `since` (or in the last `days`, 1 to 7) for one
 * saved search. Reads the same bounded snapshot as /api/jobs; never the database.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const cursor = url.searchParams.get("cursor") ?? undefined;
  const since = url.searchParams.get("since");
  const daysParam = url.searchParams.get("days");
  const days = daysParam === null ? undefined : Number(daysParam);
  if ((since !== null && (!ISO.test(since) || !Number.isFinite(Date.parse(since)))) ||
    (days !== undefined && (!Number.isInteger(days) || days < 1 || days > 7))) {
    return Response.json(
      { error: "Use since as a UTC timestamp or days from 1 to 7." },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  try {
    const pinned = cursor ? decodeDiscoveryCursor(cursor).asOf : undefined;
    const snapshot = await getPublicJobsSnapshot(pinned);
    const page = queryDiscoveredSince(url.searchParams, { since, days, cursor, snapshot });
    return Response.json({
      items: page.items,
      nextCursor: page.nextCursor,
      total: page.total,
      asOf: page.asOf,
      coveredThrough: page.coveredThrough,
      latestFoundAt: page.latestFoundAt,
      freshness: page.freshness,
      since: page.since,
      clamped: page.clamped,
    }, {
      // Short and private: answers depend on a per-visitor checkpoint.
      headers: { "cache-control": "private, max-age=60" },
    });
  } catch (error) {
    if (error instanceof InvalidCursorError) {
      return Response.json(
        { code: "CURSOR_REFRESH_REQUIRED", error: "The jobs changed while loading. Check again to start over." },
        { status: 409, headers: { "cache-control": "no-store" } },
      );
    }
    return Response.json(
      { error: "The live jobs feed is temporarily unavailable. Please try again." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
