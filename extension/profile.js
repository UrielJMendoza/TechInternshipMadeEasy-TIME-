// The website and the extension share this small, explicit list. Never expose
// other browser storage (including saved jobs and notes) to the extension.
export const PROFILE_KEY = "timley:autofill:v1";
export const groups = [
  { title: "Contact", fields: [
    ["first", "First name", "given-name"],
    ["last", "Last name", "family-name"],
    ["preferred", "Preferred name", "nickname"],
    ["email", "Email", "email"],
    ["phone", "Phone", "tel"],
    ["city", "City", "address-level2"],
    ["state", "State or province", "address-level1"],
    ["postal", "ZIP or postal code", "postal-code"],
    ["country", "Country", "country-name"],
  ] },
  { title: "Links", fields: [
    ["linkedin", "LinkedIn", "url"],
    ["github", "GitHub", "url"],
    ["website", "Portfolio or website", "url"],
  ] },
  { title: "Education", fields: [
    ["school", "School", "off"],
    ["degree", "Degree", "off"],
    ["major", "Major", "off"],
    ["month", "Graduation month", "off"],
    ["year", "Graduation year", "off"],
  ] },
  { title: "Experience", fields: [
    ["employer", "Current employer", "organization"],
    ["jobTitle", "Current job title", "organization-title"],
  ] },
];

/** @param {string | null} raw @returns {Record<string, string>} */
export function parseProfile(raw) {
  const profile = {};
  try {
    const data = JSON.parse(raw);
    for (const { fields } of groups) {
      for (const [key] of fields) {
        if (typeof data?.[key] === "string" && data[key].trim()) {
          profile[key] = data[key].trim().slice(0, 300);
        }
      }
    }
  } catch { /* Start with a blank profile if storage was corrupted. */ }
  return profile;
}

export function withFullName(profile) {
  return profile.first && profile.last
    ? { ...profile, full: profile.first + " " + profile.last }
    : profile;
}
