import {
  generateAuthenticationOptions, generateRegistrationOptions,
  verifyAuthenticationResponse, verifyRegistrationResponse,
} from "npm:@simplewebauthn/server@14.2.0";
import { preferences } from "./preferences.ts";
import { boundedJson } from "../../../lib/http/bounded-json.ts";

const rpID = "timley.dev";
const expectedOrigin = "https://" + rpID;
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const root = Deno.env.get("SUPABASE_URL")! + "/rest/v1/";

async function db(path: string, method = "GET", body?: unknown) {
  const response = await fetch(root + path, {
    method, headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "return=representation" },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) throw new Error("Database unavailable");
  return response.json();
}

async function digest(token: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, "0")).join("");
}

const response = (data: object, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const denied = () => response({ error: "Sign in again with your passkey." }, 401);
const invalid = () => response({ error: "Invalid request." }, 400);

async function handle(request: Request) {
  if (request.method !== "POST" || !request.headers.get("content-type")?.startsWith("application/json")) return invalid();
  const raw = await boundedJson(request, 24000).catch(() => null);
  if (!raw || typeof raw !== "object") return invalid();
  const body = raw as Record<string, unknown>;
  const { action, challenge, session } = body;
  const prefs = preferences(body.preferences);

  if (action === "begin-register" || action === "begin-login") {
    const register = action === "begin-register";
    const options = register
      ? await generateRegistrationOptions({
        rpID, rpName: "Timley", userName: "Daily picks " + crypto.randomUUID().slice(0, 6),
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        supportedAlgorithmIDs: [-7, -257], timeout: 120000,
      })
      : await generateAuthenticationOptions({ rpID, userVerification: "required", timeout: 120000 });
    const ok = await db("rpc/start_match_challenge", "POST", {
      p_challenge: options.challenge, p_purpose: register ? "register" : "login",
    });
    return ok ? response({ options }) : response({ error: "Please try again in a few minutes." }, 429);
  }

  const now = encodeURIComponent(new Date().toISOString());
  if (action === "register" || action === "login") {
    if (typeof challenge !== "string" || !/^[A-Za-z0-9_-]{32,128}$/.test(challenge)) return denied();
    const credential = body.credential as Parameters<typeof verifyAuthenticationResponse>[0]["response"];
    if (typeof credential?.id !== "string" || !/^[a-zA-Z0-9_-]{1,1400}$/.test(credential.id)) return invalid();
    // Atomic DELETE RETURNING burns the challenge before checking the signature.
    const [consumed] = await db("match_challenges?challenge=eq." + challenge + "&purpose=eq." + action + "&expires_at=gt." + now, "DELETE");
    if (!consumed) return denied();
    const checks = { expectedChallenge: challenge, expectedOrigin, expectedRPID: rpID, requireUserVerification: true };
    let saved = prefs;
    if (action === "register") {
      if (!prefs) return invalid();
      const result = await verifyRegistrationResponse({
        ...checks, response: body.credential as Parameters<typeof verifyRegistrationResponse>[0]["response"],
        supportedAlgorithmIDs: [-7, -257],
      }).catch(() => null);
      if (!result?.verified || result.registrationInfo.credential.id !== credential.id) return denied();
      const { id, publicKey, counter } = result.registrationInfo.credential;
      await db("match_accounts", "POST", { credential_id: id, credential_key: btoa(String.fromCharCode(...publicKey)), sign_count: counter, preferences: prefs });
    } else {
      const path = "match_accounts?credential_id=eq." + credential.id;
      const [account] = await db(path);
      if (!account) return denied();
      const result = await verifyAuthenticationResponse({
        ...checks, response: credential,
        credential: { id: credential.id, publicKey: Uint8Array.from(atob(account.credential_key), char => char.charCodeAt(0)), counter: account.sign_count },
      }).catch(() => null);
      if (!result?.verified) return denied();
      const [updated] = await db(path + "&sign_count=eq." + account.sign_count, "PATCH", { sign_count: result.authenticationInfo.newCounter });
      if (!updated) return denied();
      saved = preferences(updated.preferences);
    }
    const token = crypto.randomUUID() + crypto.randomUUID();
    await db("match_sessions", "POST", { token_hash: await digest(token), credential_id: credential.id });
    return response({ token, preferences: saved });
  }

  if (typeof session !== "string" || !/^[a-f0-9-]{72}$/.test(session)) return denied();
  const path = "match_sessions?token_hash=eq." + await digest(session);
  if (action === "logout") {
    await db(path, "DELETE");
    return response({ ok: true });
  }
  const [active] = await db(path + "&expires_at=gt." + now + "&select=credential_id");
  if (!active) return denied();
  const account = "match_accounts?credential_id=eq." + active.credential_id + "&select=preferences";
  if (action === "delete") {
    await db(account, "DELETE");
    return response({ ok: true });
  }
  if (action === "read" || (action === "save" && prefs)) {
    const [row] = action === "read" ? await db(account) : await db(account, "PATCH", { preferences: prefs });
    return row ? response({ preferences: preferences(row.preferences) }) : denied();
  }
  return invalid();
}

Deno.serve(async request => {
  try { return await handle(request); }
  catch { return response({ error: "Passkey service unavailable. Try again later." }, 503); }
});
