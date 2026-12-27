import { broaderSearches, decodeJobCursor, InvalidCursorError, parseFilters, queryJobs } from "@/lib/jobs";
import { JOBS_API_CACHE } from "@/lib/http/cache-policy";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const filters = parseFilters(url.searchParams);
  const cursor = url.searchParams.get("cursor") ?? undefined;

  try {
    const cursorSnapshot = cursor ? decodeJobCursor(cursor).asOf : undefined;
    const snapshot = await getPublicJobsSnapshot(cursorSnapshot);
    const page = queryJobs(filters, { cursor, limit: 36, snapshot });
    return Response.json(
      {
        items: page.items, nextCursor: page.nextCursor, total: page.total,
        through: snapshot.fallbackCapturedAt ?? snapshot.asOf, cached: !!snapshot.fallbackCapturedAt,
        alternatives: page.total ? [] : broaderSearches(filters, snapshot, page.evaluatedAt),
      },
      { headers: { "cache-control": JOBS_API_CACHE } },
    );
  } catch (error) {
    if (error instanceof InvalidCursorError) {
      return Response.json(
        {
          code: "CURSOR_REFRESH_REQUIRED",
          error: "The jobs changed since this page was loaded. Refreshing keeps your filters intact.",
        },
        { status: 409, headers: { "cache-control": "no-store" } },
      );
    }
    return Response.json(
      { error: "The live jobs feed is temporarily unavailable. Please try again." },
      { status: 503, headers: { "cache-control": "no-store" } },
    );
  }
}
