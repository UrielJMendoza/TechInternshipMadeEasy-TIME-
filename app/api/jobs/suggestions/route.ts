import { getSearchSuggestions } from "@/lib/jobs";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";

export async function GET() {
  try {
    return Response.json(getSearchSuggestions(await getPublicJobsSnapshot()), {
      headers: { "Cache-Control": "public, max-age=600, s-maxage=900, stale-while-revalidate=1800" },
    });
  } catch {
    return Response.json({ error: "Suggestions unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
