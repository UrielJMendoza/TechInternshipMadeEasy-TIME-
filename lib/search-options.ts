export type Directory = { titles: string[]; companies: string[]; places: string[] };
export type Option = { name: string; kind: "Role" | "Company" | "Location" };

const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}+#]+/gu, " ").trim();

// Prefer exact names and starts of words, then keep the feed's frequency order.
export function searchOptions(data: Directory, field: "q" | "location", input: string): Option[] {
  const query = normalize(input);
  if (input.trim() && !query) return [];
  const tokens = query.split(" ");
  const matches = (values: string[], kind: Option["kind"]) => values.flatMap(name => {
    const value = normalize(name);
    if (!value) return [];
    if (value === query) return [{ name, kind, rank: 0 }];
    if (value.startsWith(query)) return [{ name, kind, rank: 1 }];
    const words = value.split(" ");
    if (tokens.every(t => words.some(w => w.startsWith(t)))) return [{ name, kind, rank: 2 }];
    return [];
  });
  const sort = (a: { rank: number }, b: { rank: number }) => a.rank - b.rank;
  if (field === "location") return matches(data.places, "Location").sort(sort).slice(0, 5);
  const roles = matches(data.titles, "Role").sort(sort);
  const companies = matches(data.companies, "Company").sort(sort);
  return [...roles.slice(0, 3), ...companies.slice(0, 2), ...roles.slice(3, 5), ...companies.slice(2, 5)]
    .sort(sort).slice(0, 5);
}
