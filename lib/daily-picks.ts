import type { Preferences } from "@/supabase/functions/matches/preferences";
import type { JobCardData } from "@/app/components/job-types";

export function matchQuery(prefs: Preferences) {
  const params = new URLSearchParams();
  if (prefs.role !== "all") params.set("level", prefs.role);
  if (prefs.field === "software" || prefs.field === "data") {
    params.set("major", "computer-science");
    params.set("niche", prefs.field === "software" ? "software-engineering" : "data-ml");
  } else if (prefs.field !== "all") params.set("major", prefs.field);
  if (prefs.keyword) params.set("q", prefs.keyword);
  if (prefs.location) params.set("location", prefs.location);
  if (prefs.remote) params.set("remote", "true");
  return params.toString();
}

// Prefer different employers, then use other matches if options are limited.
export function dailyPicks(items: JobCardData[], excluded: Set<string>, limit = 5) {
  const companies = new Set<string>();
  const first: JobCardData[] = [];
  const extras: JobCardData[] = [];
  for (const item of items) {
    if (excluded.has(item.id) || item.legacyIds?.some(id => excluded.has(id))) continue;
    const company = item.company.toLowerCase();
    (companies.has(company) ? extras : first).push(item);
    companies.add(company);
  }
  return [...first, ...extras].slice(0, limit);
}
