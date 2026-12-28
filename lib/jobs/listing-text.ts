/**
 * Clean up the text that job lists and employer boards supply, so the same
 * place, employer or pay rate always reads the same way. These functions only
 * change how a value is written. They never add a fact the source left out.
 */

const STATES: Readonly<Record<string, string>> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO", connecticut: "CT",
  delaware: "DE", florida: "FL", georgia: "GA", hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI",
  minnesota: "MN", mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV",
  "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC",
  "north dakota": "ND", ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI",
  "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT",
  virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "district of columbia": "DC",
};
const STATE_NAMES: ReadonlyMap<string, string> = new Map(Object.entries(STATES).map(([name, code]) =>
  [code, name.replace(/\b(?!of\b)[a-z]/g, (letter) => letter.toUpperCase())]));

const COUNTRY = /^(?:usa?|u\.s\.a?\.?|united states(?: of america)?)$/i;
const UNITED_STATES = "United States";

function stateCode(value: string): string | undefined {
  const text = value.trim();
  if (/^[A-Z]{2}$/.test(text)) return STATE_NAMES.has(text) ? text : undefined;
  return STATES[text.toLowerCase().replace(/\s+/g, " ")];
}

export type ListingLocation = {
  /** Readable places separated by "; ", such as `Austin, TX; San Jose, CA`. */
  label: string;
  /** Set only when the location text itself names the arrangement. */
  workplace?: "Remote" | "Hybrid" | "On-site";
};

const ARRANGEMENTS = [
  ["Remote", /\bremote\b/i],
  ["Hybrid", /\bhybrid\b/i],
  ["On-site", /\bon[- ]?site\b|\bin[- ]office\b|\(office\)/i],
] as const;
const ARRANGEMENT_WORDS = /\(?\b(?:remote|hybrid|on[- ]?site|in[- ]office|office)\b\)?/gi;

// Cities that lists write next to "New York" without a state of their own.
const LARGE_CITIES = new Set(["san francisco", "los angeles", "chicago", "boston", "seattle", "austin", "denver", "atlanta"]);

/** `ST` or `State` before the city, as store and plant codes write it. */
function countryFirst(text: string): string {
  const rest = text.replace(/^\(?usa?\)?[\s,:-]+(?=[a-z])/i, "");
  if (rest === text) return text;
  // "(USA) KY ASHLAND 01426 WM SUPER" and "USA NE - Columbus".
  const coded = rest.match(/^([A-Z]{2})\b[\s,-]+([A-Za-z][A-Za-z .'-]*)/);
  if (!coded || !STATE_NAMES.has(coded[1])) return `${rest}, USA`;
  const city = coded[2].trim();
  return `${/[a-z]/.test(city) ? city : city.replace(/[A-Z][A-Z']*/g, (word) => word[0] + word.slice(1).toLowerCase())}, ${coded[1]}`;
}

const TRAILING_COUNTRY = /([\s,-]+)\(?(?:USA?|United States(?: of(?: America)?)?)\)?(?=\s*(?:\+\d+\s*)?$)/i;

/** `City, ST` for one place, or null when nothing but filler is left. */
function place(raw: string): string | null {
  // "North America/USA/Missouri/St...." cuts the city short, so keep the state.
  const path = raw.match(/^North America\/USA\/([^/]+)\/(.*?)(\.{3,}|…)?$/i);
  if (path) return place(path[3] ? path[1] : `${path[2]}, ${path[1]}`);
  const text = countryFirst(raw
    .replace(ARRANGEMENT_WORDS, " ")
    .replace(/\bN\/A\b/gi, " ")
    .replace(/(?:\.{3}|…)\s*$/, "")
    .replace(/^[\s,-]*in\s+|\s+in\s*$/, " ")
    .trim()
    .replace(/^United States-(?=[A-Z])/, "USA - "))
    .replace(/\bUS-([A-Z]{2})\b/, "$1")
    .replace(TRAILING_COUNTRY, ", USA")
    .replace(/^([A-Za-z .'-]+[a-z]) ([A-Z]{2}), USA/, (all, city: string, code: string) =>
      STATE_NAMES.has(code) ? `${city}, ${code}, USA` : all);
  const more = text.match(/(?:^|\s)\+\d{1,2}\s*$/)?.[0].trim();
  const parts = text.replace(/(?:^|\s)\+\d{1,2}\s*$/, "")
    .split(/\s*,\s*|\s+[-–—|/]\s+/)
    // "Waynesboro-Pennsylvania", but not "Winston-Salem".
    .flatMap((part) => stateCode(part.split("-").at(-1)!) && /[a-z]-[A-Z]/.test(part) ? part.split("-") : [part])
    .map((part) => part.replace(/\s+/g, " ").replace(/^[\s\-–—|/:.(]+|[\s\-–—|/:)]+$/g, "").replace(/\s+\d{5}(?:-\d{4})?$/, ""))
    .filter((part) => part && !/^\d{5}(?:-\d{4})?$/.test(part));
  const named = parts.filter((part) => !COUNTRY.test(part));
  if (!named.length) return parts.length ? UNITED_STATES : null;

  let label: string;
  const last = stateCode(named.at(-1)!);
  const first = stateCode(named[0]);
  if (named.length === 1) {
    // "New York, United States" can mean the city or the state; leave it alone.
    label = last ? STATE_NAMES.get(last)! : named[0];
  } else if (last === "NY" && named.length === 2 && LARGE_CITIES.has(named[0].toLowerCase())) {
    label = `${named[0]}; New York, NY`;
  } else if (last) {
    // Drop a street address or neighborhood in front of the city.
    const city = named.at(-2)!;
    label = `${city === "New York City" ? "New York" : city}, ${last}`;
  } else if (first && parts.length > named.length) {
    // Country and state come first on some boards: "USA - California - Santa Clara".
    label = `${named.at(-1)}, ${first}`;
  } else {
    label = named.join(", ");
  }
  return more ? `${label} ${more}` : label;
}

/** Remember results for text that many listings share. */
function remember<Value>(compute: (raw: string) => Value): (raw: string) => Value {
  const known = new Map<string, Value>();
  return (raw) => {
    let value = known.get(raw);
    if (value === undefined) {
      if (known.size >= 10_000) known.clear();
      known.set(raw, value = compute(raw));
    }
    return value;
  };
}

// Four in five locations already read "City, ST", alone or in a list.
const TIDY_LOCATION = /^(?!.*(?:New York City|Remote|Hybrid|[Oo]nsite|Office|USA?\b))[A-Z][A-Za-z.' ]+, [A-Z]{2}(?:; [A-Z][A-Za-z.' ]+, [A-Z]{2})*$/;

/** Make one listing's location readable. Unknown formats keep their own words. */
export const parseLocation = remember((raw: string): ListingLocation => {
  if (TIDY_LOCATION.test(raw)) return { label: raw };
  const source = raw.normalize("NFKC").replace(/\s+/g, " ").trim();
  const segments = source.split(/\s*[;|]\s*|(?<=, [A-Z]{2})\s+or\s+(?=[A-Z])/).filter(Boolean);
  const places: string[] = [];
  for (const segment of segments) {
    // "Durham, NC, New York, NY" lists two places without a separator.
    const pairs = /^(?:[^,;]+, [A-Z]{2}(?:, |$)){2,}$/.test(segment) ? segment.match(/[^,]+, [A-Z]{2}(?=, |$)/g) : null;
    for (const item of pairs ?? [segment]) {
      for (const label of place(item.replace(/^, /, ""))?.split("; ") ?? []) {
        if (!places.includes(label)) places.push(label);
      }
    }
  }
  // The country adds nothing next to a city in it.
  const specific = places.filter((label) => label !== UNITED_STATES);
  const found = ARRANGEMENTS.filter(([, pattern]) => segments.length > 0 && segments.every((segment) => pattern.test(segment)));
  return {
    label: (specific.length ? specific : places).join("; ") || (/\bremote\b/i.test(source) ? "Remote" : source),
    workplace: found.length === 1 ? found[0][0] : undefined,
  };
});

/** The arrangement an employer put in the title, such as "Finance Intern (Hybrid)". */
export function workplaceInTitle(title: string): ListingLocation["workplace"] {
  const named = title.match(/[([]\s*(remote|hybrid|on[- ]?site)\s*[)\]]|[-–—|,]\s*(remote|hybrid|on[- ]?site)\s*$/i);
  const word = (named?.[1] ?? named?.[2])?.toLowerCase();
  return !word ? undefined : word === "remote" ? "Remote" : word === "hybrid" ? "Hybrid" : "On-site";
}

/** Drop a place at the end of a title when the listing already shows it. */
export function withoutRepeatedPlace(title: string, location: string): string {
  if (!/, ?[A-Z]{2}\)?$/.test(title)) return title;
  const end = title.match(/^(.{8,}?)\s*(?:[-–—|,]\s*|\()([A-Z][A-Za-z .'-]+,\s*[A-Z]{2})\)?$/);
  const place = end && parseLocation(end[2]);
  // Keep "Onsite in Dallas, TX": it says more than the place.
  return end && place && place.label === location && !place.workplace ? end[1].replace(/[\s\-–—|,]+$/, "") : title;
}

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };

function plainText(raw: string): string {
  return raw
    .replace(/&(amp|quot|apos|lt|gt|nbsp);/g, (_, name: string) => ENTITIES[name])
    .replace(/&#(\d{2,5});/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/[\u200b-\u200d\ufeff]/g, "")
    .replace(/\*\*|__/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const KEEP_UPPERCASE = new Set(("AI API AR ASIC BI CAD CI CPU CS DB EE EV FP FPGA GIS GPU HPC HR HVAC II III IT IV ML MS NLP " +
  "OS PCB PM QA R&D RF RTL SOC SQL SRE SW TV UI US USA UX VLSI VR").split(" "));

// Most titles need no work, so look for a reason before doing any.
const UNTIDY_TITLE = /&(?:[a-z]+|#\d+);|\*\*|__|\s\s|[\u200b-\u200d\ufeff]|^[\s\-–—|,:*a-z]|[\s\-–—|,:*]$|\(\s|\s[,)]|\b(?:[Rr][Ee][Qq]|JR|R)[-\s#:\w]{0,12}\d{4}/;

/** Fix shouting and stray markup, and drop internal requisition numbers. */
export function cleanTitle(raw: string): string {
  if (!UNTIDY_TITLE.test(raw) && /[a-z]/.test(raw)) return raw;
  let title = plainText(raw)
    .replace(/\s*[-–—|,]?\s*[([]?\b(?:req(?:uisition)?(?:\s*(?:id|no\.?|number|#))?[\s:#-]*|JR|R)-?\d{4,}\b[)\]]?/gi, "")
    .replace(/\(\s*\)|\[\s*\]/g, "")
    .replace(/\s+/g, " ")
    .replace(/\(\s+/g, "(")
    .replace(/\s+([,)])/g, "$1")
    .replace(/^[\s\-–—|,:*]+|[\s\-–—|,:*]+$/g, "");
  if (title.length > 5 && /[A-Z]/.test(title) && !/[a-z]/.test(title)) {
    title = title.replace(/[A-Z][A-Z'’&]*/g, (word) =>
      KEEP_UPPERCASE.has(word) ? word : word[0] + word.slice(1).toLowerCase());
  }
  // "barista" but not "iOS" or "eCommerce".
  if (/^[a-z]+(?:\s|$)/.test(title)) title = title[0].toUpperCase() + title.slice(1);
  return title || raw.trim();
}

/** Use the everyday name: "HP Inc." and "HP Inc" are both "HP". */
export const cleanCompany = remember((raw: string): string => {
  let name = plainText(raw).replace(/\s*\((?:all jobs|careers|jobs)\)$/i, "");
  for (let previous = ""; previous !== name;) {
    previous = name;
    name = name.replace(/,?\s+(?:inc|llc|l\.l\.c|ltd|incorporated)\.?$/i, "").trim();
  }
  // Some boards supply only their address: "stealth-startup-community".
  if (/^[a-z]+(?:-[a-z]+)+$/.test(name)) {
    name = name.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
  }
  return name || raw.trim();
});

export type JobFields = { category: string; majorIds?: readonly string[]; nicheIds?: readonly string[] };

// Titles that say their field in words the importer's rules do not cover.
const FIELD_RULES: readonly (readonly [pattern: RegExp, major: string, niche: string, category: string])[] = [
  [/\bcyber|\binfosec\b|\bsecurity\b|\bdevsecops\b|\bC?SOC (?:analyst|intern)/i, "computer-science", "security", "security"],
  [/\bdata\b|\banalytics\b|\bmachine learning\b|\b(?:ML|AI|NLP)\b|\bbusiness intelligence\b|\bcomputer vision\b|\bperception\b|\bapplied scientist\b|\bbioinformatics\b/i, "computer-science", "data-ml", "data-ml"],
  [/\bsoftware\b|\bapplication development\b|\bdeveloper\b|\bprogrammer\b|\bfull[- ]?stack\b|\b(?:front|back)[- ]?end\b|\bweb\b/i, "computer-science", "software-engineering", "software"],
  [/\bVLSI\b|\bRTL\b|\bASIC\b|\bFPGA\b|\b(?:physical|logic) design\b|\bdesign verification\b|\bSSD\b|\bsilicon\b|\bsemiconductor\b/i, "engineering", "hardware-firmware", "hardware"],
  [/\bsupply chain\b|\blogistics\b|\bprocurement\b/i, "business", "supply-chain", "supply-chain"],
  [/\bmarketing\b|\bsocial media\b|\bcommunications\b/i, "business", "marketing", "marketing"],
  [/\bfinance\b|\bfinancial\b|\btreasury\b/i, "business", "finance", "finance"],
  [/\baccounting\b|\baudit\b/i, "business", "accounting", "accounting"],
];
const INFORMATION_TECHNOLOGY = /\bIT\b|\b[Ii]nformation [Tt]echnology\b|\bTechnology (?:Intern|Analyst)\b|\bMember of Technical Staff\b/;

/**
 * Correct the field where the title is plain about it. Listings the importer
 * left without a field were missing from every major and specialization filter.
 */
export function fieldsFromTitle(title: string, given: JobFields): JobFields {
  const { category, majorIds, nicheIds } = given;
  if (!majorIds || !nicheIds) return given;
  // "St. Cloud, FL" is a place, not cloud computing.
  if (nicheIds.includes("cloud-infra") && /\bst\.? cloud\b/i.test(title) && !/\bcloud\b/i.test(title.replace(/\bst\.? cloud\b/gi, ""))) {
    return { category: "other", majorIds: ["all"], nicheIds: ["all"] };
  }
  if (nicheIds.length > 1 && !/cyber/i.test(title)) return given;
  const unsorted = nicheIds.length === 1 && nicheIds[0] === "all" && majorIds.length === 1 && majorIds[0] === "all";
  const rules = unsorted
    ? FIELD_RULES.filter(([pattern]) => pattern.test(title))
    : FIELD_RULES.slice(0, 1).filter(([, , niche]) => /\bcyber/i.test(title) && !nicheIds.includes(niche));
  if (!rules.length) {
    return unsorted && INFORMATION_TECHNOLOGY.test(title) ? { ...given, majorIds: ["all", "computer-science"] } : given;
  }
  return {
    category: unsorted ? rules[0][3] : category,
    majorIds: [...new Set([...majorIds, ...rules.map(([, major]) => major)])],
    nicheIds: [...new Set([...nicheIds, ...rules.map(([, , niche]) => niche)])],
  };
}

/** Hourly store jobs that a new-grad list picked up by mistake. */
export function isStoreShift(title: string): boolean {
  return title.includes("#") && /\bstore\s?#\s?\d/i.test(title) && /\b(?:barista|cashier|crew|clerk|associate|shift)\b/i.test(title);
}
