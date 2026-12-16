export function validName(name: unknown): name is string {
  return typeof name === "string" && /^[a-z][a-z0-9_]{2,29}$/.test(name);
}

export type Library = { ids: string[]; searches: string[] };
const fields = new Set(["level", "q", "company", "major", "niche", "term", "location", "remote",
  "sponsorship", "unrestricted", "fresh", "source", "pay", "sort"]);

// The server and edge function both allow only public listing IDs and
// canonical job-search strings. No browser storage blobs or application URLs.
export function backup(value: unknown): Library | null {
  if (!value || typeof value !== "object") return null;
  const { ids, searches } = value as Library;
  if (!Array.isArray(ids) || ids.length > 100 || !Array.isArray(searches) || searches.length > 12) return null;
  if (!ids.every(id => typeof id === "string" && /^job_[a-zA-Z0-9_-]{1,90}$/.test(id))) return null;
  if (!searches.every(query => {
    if (typeof query !== "string" || !query.length || query.length > 3000) return false;
    const params = new URLSearchParams(query);
    return params.toString() === query && [...params.keys()].every(key => fields.has(key));
  })) return null;
  return { ids: [...new Set(ids)], searches: [...new Set(searches)] };
}
