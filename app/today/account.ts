import type { Preferences } from "@/supabase/functions/matches/preferences";

export async function account(action: string, prefs?: Preferences, credential?: PublicKeyCredential) {
  const response = await fetch("/api/matches", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, preferences: prefs, credential: credential?.toJSON() }),
    signal: AbortSignal.timeout(20000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Try signing in again.");
  return data;
}

export async function authenticate(action: "login" | "register", prefs: Preferences) {
  if (!window.PublicKeyCredential?.parseRequestOptionsFromJSON || !PublicKeyCredential.parseCreationOptionsFromJSON ||
      !PublicKeyCredential.prototype.toJSON) {
    throw new Error("Passkeys need a recent browser. You can still save your picks on this device.");
  }
  if (location.origin !== "https://timley.dev") throw new Error("Passkeys are available on https://timley.dev/account.");
  const { options } = await account("begin-" + action);
  const result = action === "register"
    ? await navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options) })
    : await navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options) });
  if (!(result instanceof PublicKeyCredential)) throw new Error("Sign-in cancelled.");
  await account(action, action === "register" ? prefs : undefined, result);
  const latest = await account("read");
  if (!latest.preferences) throw new Error("Enable cookies to stay signed in.");
  return latest.preferences as Preferences;
}
