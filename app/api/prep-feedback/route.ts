import { boundedJson } from "@/lib/http/bounded-json";
import { hasJsonContentType, isCrossSiteRequest } from "@/lib/http/request-guards";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/public-config";

function result(status: number) {
  return Response.json({ ok: status === 200 }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  if (!request.headers.get("origin") || isCrossSiteRequest(request)) return result(403);
  if (!hasJsonContentType(request)) return result(415);
  const body = await boundedJson(request, 64).catch(() => null);
  if (!body || typeof body !== "object" || Object.keys(body).length !== 1 || !("answer" in body)) return result(400);
  const { answer } = body;
  if (answer !== "yes" && answer !== "maybe" && answer !== "no") return result(400);
  try {
    const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/prep_price_vote", {
      method: "POST", headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ answer }), signal: AbortSignal.timeout(7000), cache: "no-store",
    });
    return result(response.ok ? 200 : 503);
  } catch { return result(503); }
}
