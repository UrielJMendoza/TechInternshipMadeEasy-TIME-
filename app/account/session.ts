"use client";

import { useEffect, useState } from "react";
import type { Library } from "@/supabase/functions/timley-account/account-data";

export type Member = { id: string; username: string | null };
export type Session = { user: Member | null; version: number; library: (Library & { at: string }) | null };

export async function requestAccount(action: string, fields: object = {}) {
  const res = await fetch("/api/account", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...fields }), cache: "no-store",
    signal: AbortSignal.timeout(22000), referrerPolicy: "strict-origin",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Please try again.");
  return data;
}

const event = "timley:account-changed";
let pending: Promise<Session> | undefined;
function read() {
  if (!pending) {
    const current = requestAccount("read").finally(() => {
      if (pending === current) pending = undefined;
    });
    pending = current;
  }
  return pending;
}

export function refreshAccount(session?: Session) {
  pending = undefined;
  window.dispatchEvent(new CustomEvent(event, { detail: session }));
  try { localStorage.setItem(event, String(Date.now())); } catch { /* Recheck on next navigation. */ }
}

export function useSession() {
  const [session, setSession] = useState<Session>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let revision = 0;
    const refresh = (e?: Event) => {
      const attempt = ++revision;
      if (e instanceof CustomEvent && e.detail) {
        setFailed(false);
        setSession(e.detail);
        return;
      }
      read().then(result => {
        if (attempt !== revision) return;
        setFailed(false);
        setSession(result);
      }).catch(() => {
        if (attempt !== revision) return;
        setSession(undefined);
        setFailed(true);
      });
    };
    const otherTab = (e: StorageEvent) => { if (e.key === event) { pending = undefined; setSession(undefined); refresh(); } };
    const returned = (e: PageTransitionEvent) => { if (e.persisted) refresh(); };
    refresh();
    window.addEventListener(event, refresh);
    window.addEventListener("storage", otherTab);
    window.addEventListener("pageshow", returned);
    return () => {
      revision++;
      window.removeEventListener(event, refresh);
      window.removeEventListener("storage", otherTab);
      window.removeEventListener("pageshow", returned);
    };
  }, []);
  return { session, failed };
}
