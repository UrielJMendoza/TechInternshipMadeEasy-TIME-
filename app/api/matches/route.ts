import { boundedJson } from "@/lib/http/bounded-json";
import { hasJsonContentType, isCrossSiteRequest } from "@/lib/http/request-guards";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/public-config";
import { preferences } from "@/supabase/functions/matches/preferences";

const sessionKey = "__Host-timley-session";
const challengeKey = "__Host-timley-challenge";
const actions = ["begin-register", "begin-login", "register", "login", "read", "save", "logout", "delete"];
function result(data: object, status = 200) {
  return Response.json(data, { status, headers: { "cache-control": "private, no-store" } });
}
function cookie(response: Response, key: string, value: string, age: number) {
  response.headers.append("Set-Cookie", key + "=" + value + "; Path=/; Max-Age=" + age + "; Secure; HttpOnly; SameSite=Strict");
  return response;
}

export async function POST(request: Request) {
  if (isCrossSiteRequest(request) || !request.headers.get("origin")) return result({ error: "Invalid origin." }, 403);
  if (!hasJsonContentType(request)) return result({ error: "Send JSON." }, 415);
  const body = await boundedJson(request, 22000).catch(() => null);
  if (!body || typeof body !== "object") return result({ error: "Invalid request." }, 400);
  const { action, credential, preferences: input } = body as Record<string, unknown>;
  if (typeof action !== "string" || !actions.includes(action)) return result({ error: "Unknown action." }, 400);
  const prefs = preferences(input);
  if (["save", "register"].includes(action) && !prefs) return result({ error: "Check your filters." }, 400);
  function read(key: string) {
    return request.headers.get("cookie")?.split(/; */).find(c => c.startsWith(key + "="))?.slice(key.length + 1);
  }
  const session = read(sessionKey);
  const challenge = read(challengeKey);
  if ((action === "save" || action === "delete") && (!session || !/^[a-f0-9-]{72}$/.test(session))) {
    return result({ error: "Sign in again to sync your preferences." }, 401);
  }
  if (action === "read" && !session) return result({ preferences: null });
  if (action === "logout" && !session) return result({ ok: true });
  if ((action === "register" || action === "login") && !challenge) return result({ error: "Start again with cookies enabled." }, 401);

  try {
    const res = await fetch(SUPABASE_URL + "/functions/v1/matches", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(14000),
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ action, preferences: prefs, credential, session, challenge }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 401 && ["read", "save", "delete", "logout"].includes(action)) {
        return cookie(action === "read" || action === "logout" ? result({ preferences: null }) :
          result({ error: "Session expired. Sign in again." }, 401), sessionKey, "", 0);
      }
      return result({ error: res.status === 401 ? "Couldn’t verify that passkey. Try again." :
        res.status === 429 ? "Try again in a few minutes." : "Can’t reach your account. Please try again." }, res.status);
    }
    if (action.startsWith("begin-") && /^[a-zA-Z0-9_-]{32,128}$/.test(data.options?.challenge)) {
      return cookie(result({ options: data.options }), challengeKey, data.options.challenge, 180);
    }
    if (action === "delete" || action === "logout") return cookie(result({ ok: true }), sessionKey, "", 0);
    const value = preferences(data.preferences);
    if (!value) throw new Error("Invalid account response");
    const response = result({ preferences: value });
    if (action === "register" || action === "login") {
      if (!/^[a-f0-9-]{72}$/.test(data.token)) throw new Error("Invalid session");
      cookie(response, challengeKey, "", 0);
      cookie(response, sessionKey, data.token, 2592000);
    }
    return response;
  } catch {
    return result({ error: "Couldn’t reach your account. Try again shortly." }, 503);
  }
}
