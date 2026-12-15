"use client";

import { useState, useSyncExternalStore } from "react";
import { Icon } from "./Icon";

const key = "timley:searches:v1";
const change = "timley-searches-change";
const maxSearches = 12;
const fields = new Set(["q", "company", "location", "major", "niche", "level", "term", "fresh", "remote", "sponsorship", "unrestricted", "source"]);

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

function decode(raw: string): string[] {
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.slice(0, maxSearches).filter((query) => {
      if (typeof query !== "string" || !query || query.length > 4096) return false;
      const params = new URLSearchParams(query);
      return params.toString() === query && Array.from(params.keys()).every(field => fields.has(field));
    });
  } catch { return []; }
}

function useSearches() {
  const saved = decode(useSyncExternalStore(subscribe, read, () => "[]"));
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
      setMessage(removing ? "Search removed." : "Saved on this browser. Find it on Home and My jobs.");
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
      {message && <span role="status">{message}</span>}
    </div>
  );
}

const labels: Record<string, string> = {
  remote: "Remote", sponsorship: "Visa support", unrestricted: "Hide sponsorship limits", fresh: "New in 24 h",
};

function searchLabel(params: URLSearchParams) {
  return Array.from(params, ([name, value]) => {
    if (name === "q" || name === "company" || name === "location") return value;
    return labels[name] ?? (value.charAt(0).toUpperCase() + value.slice(1)).replaceAll("-", " ");
  }).join(" · ");
}

export function SavedSearches({ compact = false }: { compact?: boolean }) {
  const { saved, message, toggle } = useSearches();
  if (!saved.length) return null;
  return (
    <section className="saved-searches" aria-label="Saved searches">
      <h2>Saved searches</h2>
      <ul>
        {saved.slice(0, compact ? 3 : maxSearches).map(query => {
          const params = new URLSearchParams(query);
          const label = searchLabel(params);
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
