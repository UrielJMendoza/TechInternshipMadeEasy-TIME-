import { boundedJson } from "@/lib/http/bounded-json";
import { hasJsonContentType, isCrossSiteRequest } from "@/lib/http/request-guards";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/public-config";
import { preferences } from "@/supabase/functions/matches/preferences";
import { backup, validName } from "@/supabase/functions/timley-account/account-data";

const key = "__Host-timley-session";
const sessionPattern = /^[0-9a-f-]{72}$/;
const actions = ["register", "login", "recover", "read", "backup", "logout", "delete"];

function reply(data: object, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
}
function cookie(response: Response, token = "") {
  response.headers.append("Set-Cookie", key + "=" + token + "; Path=/; Max-Age=" + (token ? 2592000 : 0) + "; Secure; HttpOnly; SameSite=Strict");
  return response;
}

export async function POST(request: Request) {
  if (!request.headers.get("origin") || isCrossSiteRequest(request)) return reply({ error: "Invalid origin." }, 403);
  if (!hasJsonContentType(request)) return reply({ error: "Send JSON." }, 415);
  const raw = await boundedJson(request, 55000).catch(() => null);
  if (!raw || typeof raw !== "object") return reply({ error: "Invalid request." }, 400);
  const body = raw as Record<string, unknown>;
  const { action } = body;
  if (typeof action !== "string" || !actions.includes(action)) return reply({ error: "Invalid request." }, 400);

  const session = request.headers.get("cookie")?.split(/; */).find(c => c.startsWith(key + "="))?.slice(key.length + 1);
  const signed = !!session && sessionPattern.test(session);
  const auth = ["register", "login", "recover"].includes(action);
  let data: Record<string, unknown> = { action };
  if (auth) {
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const recovery = typeof body.recovery === "string" ? body.recovery.toLowerCase().replace(/[\s-]/g, "") : "";
    if (!validName(username) || typeof body.password !== "string" || !body.password.trim() ||
        body.password.length < 12 || body.password.length > 128) {
      return reply({ error: "Use a valid username and a password with 12 to 128 characters." }, 400);
    }
    if (action === "recover" && !/^[a-f0-9]{32}$/.test(recovery)) return reply({ error: "Enter your full recovery code." }, 400);
    data = { action, username, password: body.password, recovery, preferences: preferences(body.preferences) };
  } else {
    if (!signed) {
      if (action === "read" || action === "logout") return reply({ user: null });
      return reply({ error: "Please log in again." }, 401);
    }
    data.session = session;
    if (action === "backup" || action === "delete") {
      if (typeof body.id !== "string" || !/^[a-f0-9-]{36}$/.test(body.id)) return reply({ error: "Check your account." }, 400);
      data.id = body.id;
    }
    if (action === "backup") {
      data.library = body.library === null ? null : backup(body.library);
      if (!Number.isSafeInteger(body.version) || (body.library !== null && !data.library)) {
        return reply({ error: "Save up to 100 Timley jobs and 12 searches in a backup." }, 400);
      }
      data.version = body.version;
    }
  }

  try {
    const res = await fetch(SUPABASE_URL + "/functions/v1/timley-account", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(18000),
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.status === 429) return reply({ error: "Too many attempts. Try again in 10 minutes." }, 429);
    if (res.status === 409) return reply({ error: auth ? "That username is taken. Choose another." : "Your account changed elsewhere. Reload to see the latest copy." }, 409);
    if (res.status === 401) {
      if (auth) return reply({ error: action === "recover" ? "Check your username and recovery code." : "Check your username and password." }, 401);
      if (action === "read") return cookie(reply({ user: null }));
      return cookie(reply({ error: "Your session expired. Please log in again." }, 401));
    }
    if (!res.ok) throw new Error();
    const result = await res.json();
    if (auth) {
      if (!sessionPattern.test(result.token) || action !== "login" && !/^[a-f0-9]{32}$/.test(result.code)) throw new Error();
      return cookie(reply({ ok: true, code: result.code }), result.token);
    }
    if (action === "logout" || action === "delete") return cookie(reply({ ok: true }));
    if (action === "backup") return reply({ ok: true });
    const library = backup(result.library);
    if (!result.user?.id || !Number.isSafeInteger(result.version) || result.library && !library) throw new Error();
    return reply({
      user: { id: result.user.id, username: result.user.username },
      version: result.version,
      library: library && { ...library, at: result.library.at },
    });
  } catch {
    return reply({ error: "Timley couldn’t reach your account. Please try again." }, 503);
  }
}
