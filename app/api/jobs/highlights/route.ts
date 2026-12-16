import { getPaySummary, parseFilters } from "@/lib/jobs";
import { homeHighlights } from "@/lib/jobs/highlights";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const snapshot = await getPublicJobsSnapshot();
  const summary = params.get("view") === "home" ? homeHighlights(snapshot)
    : getPaySummary(snapshot, parseFilters(params).level);
  return Response.json(summary, { headers: { "cache-control": "public, max-age=60" } });
}
