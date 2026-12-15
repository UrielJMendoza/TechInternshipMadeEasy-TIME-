// Only the fields below can be synced to a daily picks account.
export const fields = {
  all: "All fields", software: "Software", data: "Data & ML", engineering: "Engineering", business: "Business",
} as const;

export type Preferences = {
  field: keyof typeof fields;
  role: "internship" | "new-grad" | "all";
  location: string;
  keyword: string;
  remote: boolean;
};

export function preferences(value: unknown): Preferences | null {
  if (!value || typeof value !== "object") return null;
  const { field, role, location, keyword, remote } = value as Preferences;
  if (typeof field !== "string" || !Object.hasOwn(fields, field) ||
      !["internship", "new-grad", "all"].includes(role) ||
      typeof keyword !== "string" || typeof location !== "string" ||
      keyword.length > 80 || location.length > 80 || typeof remote !== "boolean") return null;
  return { field, role, location: location.trim(), keyword: keyword.trim(), remote };
}
