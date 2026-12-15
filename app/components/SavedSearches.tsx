"use client";

import { useState, useSyncExternalStore } from "react";
import { decodeSearches as decode, MAX_SEARCHES as maxSearches, SEARCHES_KEY as key, searchLabel } from "@/lib/inbox";
import { Icon } from "./Icon";

const change = "timley-searches-change";

function subscribe(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(change, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(change, notify);
  };
}

function read() {
  try { return localStorage.getItem(key) ?? "[]"; }
  catch { return "[]"; }
}

/** Saved search query strings, newest first, shared by every tab. */
export function useSavedSearchList(): string[] {
  return decode(useSyncExternalStore(subscribe, read, () => "[]"));
}

function useSearches() {
  const saved = useSavedSearchList();
  const [message, setMessage] = useState("");

  function toggle(query: string) {
    const current = decode(read());
    const removing = current.includes(query);
    if (!removing && current.length >= maxSearches) {
      setMessage("Remove a search in My jobs to make room for another.");
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(removing ? current.filter(item => item !== query) : [query, ...current]));
      window.dispatchEvent(new Event(change));
      setMessage(removing ? "Search removed." : "Saved on this browser.");
    } catch {
      setMessage("Enable browser storage to save searches.");
    }
  }
  return { saved, message, toggle };
}

export function SaveSearch({ query }: { query: string }) {
  const { saved, message, toggle } = useSearches();
  const active = saved.includes(query);
  return (
    <div className="save-search">
      <button type="button" aria-pressed={active} onClick={() => toggle(query)}>
        <Icon name={active ? "check" : "bookmark"} size={16} />{active ? "Search saved" : "Save search"}
      </button>
      {message && <span role="status">{message} {active && <a href="/inbox">Open inbox →</a>}</span>}
    </div>
  );
}

export function SavedSearches({ compact = false }: { compact?: boolean }) {
  const { saved, message, toggle } = useSearches();
  if (!saved.length) return null;
  return (
    <section className="saved-searches" aria-label="Saved searches">
      <div className="saved-searches-head">
        <h2>Saved searches</h2>
        <a className="text-link inbox-link" href="/inbox"><Icon name="bell" size={16} />New since last check</a>
      </div>
      <ul>
        {saved.slice(0, compact ? 3 : maxSearches).map(query => {
          const params = new URLSearchParams(query);
          const label = searchLabel(query);
          const fresh = params.has("fresh");
          params.set("fresh", "true");
          return <li key={query}>
            <a href={`/jobs?${query}`}><Icon name="search" size={16} />{label}</a>
            {!fresh && <a className="new-matches" href={`/jobs?${params}`} aria-label={`New in 24 hours for ${label}`}>Last 24h</a>}
            {!compact && <button type="button" onClick={() => toggle(query)} aria-label={`Remove saved search ${label}`}><Icon name="close" /></button>}
          </li>;
        })}
      </ul>
      {compact && saved.length > 3 && <a className="text-link" href="/saved">All saved searches</a>}
      {message && <span role="status">{message}</span>}
    </section>
  );
}
