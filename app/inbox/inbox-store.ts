"use client";

import { useSyncExternalStore } from "react";
import { INBOX_KEY, parseInbox, pruneInbox, type InboxState } from "@/lib/inbox";

const change = "timley-inbox-change";
// When storage is blocked the inbox still works for this visit from memory.
let memory: string | null = null;
let blocked = false;

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === INBOX_KEY) notify();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(change, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(change, notify);
  };
}

function readRaw(): string | null {
  if (blocked) return memory;
  try { return localStorage.getItem(INBOX_KEY); }
  catch {
    blocked = true;
    return memory;
  }
}

export function inboxStorageBlocked() {
  return blocked;
}

export function readInboxState(): InboxState {
  return parseInbox(readRaw()).state;
}

export function useInboxRaw(): string | null {
  return useSyncExternalStore(subscribe, readRaw, () => null);
}

/**
 * Read-modify-write against the latest stored copy, so a change made in
 * another tab since this one rendered is kept rather than overwritten.
 * Returns false when the change only lasts for this visit.
 */
export function updateInbox(apply: (state: InboxState) => InboxState, queries: readonly string[]): boolean {
  const next = JSON.stringify(pruneInbox(apply(parseInbox(readRaw()).state), queries));
  memory = next;
  let stored = !blocked;
  if (stored) {
    try { localStorage.setItem(INBOX_KEY, next); }
    catch { blocked = true; stored = false; }
  }
  window.dispatchEvent(new Event(change));
  return stored;
}
