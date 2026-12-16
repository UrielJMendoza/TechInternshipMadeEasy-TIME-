export type JobCardData = {
  id: string;
  eligibilityNeedsReview?: boolean;
  evidenceUrl?: string;
  evidenceCheckedAt?: string;
  deadline?: string;
  degrees?: readonly string[];
  requirements?: readonly string[];
  legacyIds?: readonly string[];

  company: string;
  title: string;
  location: string;
  freshnessLabel: string;
  freshnessKind: "posted" | "reported" | "found";
  roleLevel: "Internship" | "New grad";
  workplace: "Remote" | "Hybrid" | "On-site" | "Not confirmed";
  compensation?: string;
  payScale?: import("@/lib/jobs").PayScale;
  sponsorship?: "Confirmed" | "Not offered";
  /** Reported by a community list, not checked with the employer. */
  listedRestriction?: "No sponsorship" | "US citizens only";
  logoText: string;
  logoTone: string;
  companyDomain?: string;
  applyUrl: string;
  sourceNames: string[];
  team?: string;
  summary?: string;
  titleIncomplete?: boolean;
  dateProvenance?: "employer-verified" | "source-reported";
  possibleRepost?: boolean;
  postedAt?: string | null;
  postedAtPrecision?: "date" | "timestamp";
  firstSeenAt?: string;
  lastSeenAt?: string;
  lastCheckedAt?: string;
  isNew?: boolean;
  foundLabel?: string;
  possiblyClosed?: boolean;
};

export type JobFilters = {
  q: string;
  company: string;
  level: "all" | "internship" | "new-grad";
  major: "all" | "computer-science" | "engineering" | "business";
  niche: string;
  location: string;
  remote: boolean;
  sponsorship: boolean;
  unrestricted: boolean;
  fresh: boolean;
  pay: string;
  sort: "" | "pay";
  term: string;
  source: string;
};
