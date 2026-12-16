import { timingSafeEqual } from "node:crypto";
import { boundedJson } from "../../../lib/http/bounded-json.ts";
import { preferences } from "../matches/preferences.ts";
import { backup, validName } from "./account-data.ts";

const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const root = Deno.env.get("SUPABASE_URL")! + "/rest/v1/";
const encoder = new TextEncoder();
const hex = (data: ArrayBuffer) => Array.from(new Uint8Array(data), x => x.toString(16).padStart(2, "0")).join("");
const secret = () => hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
const digest = async (value: string) => hex(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
const json = (data: object, status = 200) => Response.json(data, { status, headers: { "cache-control": "no-store" } });
const fail = (status: number) => json({ ok: false }, status);

async function derive(password: string, salt: string) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({
    name: "PBKDF2", iterations: 600000, hash: "SHA-256", salt: encoder.encode(salt),
  }, material, 256));
}

async function db(path: string, method = "GET", body?: unknown) {
  const res = await fetch(root + path, {
    method, signal: AbortSignal.timeout(7000),
    headers: { apikey: key, authorization: "Bearer " + key, "content-type": "application/json", Prefer: "return=representation" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error("Storage unavailable");
  return res.json();
}

async function authenticate(body: Record<string, unknown>) {
  const { action, username, password, recovery } = body;
  if (!validName(username) || typeof password !== "string" || password.length < 12 ||
      password.length > 128 || !password.trim()) return fail(400);
  if (action === "recover" && (typeof recovery !== "string" || !/^[a-f0-9]{32}$/.test(recovery))) return fail(400);
  const allowed = await db("rpc/timley_throttle", "POST", { p_name: await digest(username), p_action: action });
  if (!allowed) return fail(429);

  const creating = action === "register";
  const reset = action === "recover";
  const [stored] = creating ? [] : await db("timley_credentials?username=eq." + username + "&select=salt,verifier,recovery_hash");
  const salt = creating || reset ? secret() : stored?.salt ?? secret();
  const verifier = await derive(password, salt);
  const verified = reset ? await digest(String(recovery)) : verifier;
  const expected = reset ? stored?.recovery_hash : stored?.verifier;
  if (!creating && (!stored || !timingSafeEqual(encoder.encode(verified), encoder.encode(expected)))) return fail(401);

  const token = crypto.randomUUID() + crypto.randomUUID();
  const code = creating || reset ? secret() : undefined;
  const issued = await db("rpc/timley_issue", "POST", {
    p_name: username, p_action: action, p_verified: verified, p_token: await digest(token),
    p_salt: salt, p_verifier: verifier, p_recovery: code ? await digest(code) : null,
    p_prefs: preferences(body.preferences) ?? { role: "internship", field: "all", keyword: "", location: "", remote: false },
  });
  return issued ? json({ token, code }) : fail(creating ? 409 : 401);
}

async function handle(request: Request) {
  if (request.method !== "POST" || !request.headers.get("content-type")?.startsWith("application/json")) return fail(400);
  const raw = await boundedJson(request, 60000).catch(() => null);
  if (!raw || typeof raw !== "object") return fail(400);
  const body = raw as Record<string, unknown>;
  const { action, session, version } = body;
  if (action === "register" || action === "login" || action === "recover") return authenticate(body);
  if (typeof session !== "string" || !/^[0-9a-f-]{72}$/.test(session)) return fail(401);
  const path = "match_sessions?token_hash=eq." + await digest(session);
  if (action === "logout") {
    await db(path, "DELETE");
    return json({ ok: true });
  }
  const [active] = await db(path + "&expires_at=gt." + encodeURIComponent(new Date().toISOString()) + "&select=credential_id");
  if (!active) return fail(401);
  const id = encodeURIComponent(active.credential_id);
  const account = "match_accounts?credential_id=eq." + id;
  const [info] = await db(account + "&select=account_id,library_version,library,timley_credentials(username)");
  if (!info) return fail(401);
  const user = { id: info.account_id, username: info.timley_credentials?.username ?? null };
  if (action === "read") return json({ user, version: info.library_version, library: info.library });
  if (body.id !== user.id) return fail(409);
  if (action === "delete") {
    await db(account, "DELETE");
    return json({ ok: true });
  }
  if (action !== "backup" || !Number.isSafeInteger(version)) return fail(400);
  if (version !== info.library_version) return fail(409);
  const library = body.library === null ? null : backup(body.library);
  if (body.library !== null && !library) return fail(400);
  const next = info.library_version + 1;
  const [updated] = await db(account + "&library_version=eq." + version + "&select=account_id", "PATCH", {
    library_version: next, library: library && { ...library, at: new Date().toISOString() },
  });
  return updated ? json({ ok: true }) : fail(409);
}

Deno.serve(async request => {
  try { return await handle(request); }
  catch { return fail(503); }
});
