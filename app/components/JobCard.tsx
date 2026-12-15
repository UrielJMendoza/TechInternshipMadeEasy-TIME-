"use client";

import type { JobCardData } from "./job-types";
import { CompanyLogo } from "./CompanyLogo";
import { FoundTime, Recency } from "./Recency";
import { JobActions } from "./JobActions";
import { jobDetailHref } from "@/lib/navigation/job-return-path";

type JobCardProps = {
  job: JobCardData;
  tracker?: boolean;
  returnTo?: string;
};

export function JobCard({ job, tracker = false, returnTo = "/jobs" }: JobCardProps) {
  const titleId = `job-${job.id}-title`;
  const cardId = `listing-${job.id}`;
  const compensation = job.compensation?.replace(/[–—]/g, " to ");
  const sponsorship =
    job.sponsorship === "Confirmed"
      ? "Visa support confirmed"
      : job.sponsorship === "Not offered"
        ? "No visa support"
        : job.listedRestriction
          ? `Listed as ${job.listedRestriction === "US citizens only" ? "US citizens only" : "no sponsorship"}`
          : undefined;
  const compensationAndSponsorship = [compensation, sponsorship].filter(Boolean).join(" · ");
  // Saved jobs keep the flag from when they were saved, so only fresh feeds show it.
  const showNewBadge = Boolean(job.isNew) && !tracker;
  const foundLabel = tracker ? undefined : job.foundLabel;

  return (
    <article className="job-card" id={cardId} aria-labelledby={titleId}>
      <CompanyLogo company={job.company} domain={job.companyDomain} />
      <div className="job-primary">
        <a className="job-card-link" href={jobDetailHref(job.id, `${returnTo}#${cardId}`)}>
          <h3 id={titleId}>
            {showNewBadge ? <span className="new-badge">New<span className="sr-only">, found in the last 24 hours:</span></span> : null}
            {job.title}
          </h3>
        </a>
        {job.titleIncomplete ? (
          <span className="job-title-note">Source title appears shortened</span>
        ) : null}
        {job.eligibilityNeedsReview ? <span className="job-title-note">Check graduate eligibility with employer</span> : null}
        {job.possiblyClosed ? <span className="job-title-note stale-note">Posted 60+ days ago, may be closed</span> : null}
        <p className="job-company">
          <span>{job.company}</span>
          <span aria-hidden="true">·</span>
          <span>{job.location}</span>
        </p>
      </div>
      <div className="job-facts" aria-label="Job details">
        <span className="recency-stack">
          <Recency
            kind={job.freshnessKind}
            label={job.freshnessLabel}
            timestamp={job.postedAt ?? job.firstSeenAt}
            precision={job.postedAtPrecision}
            recalculate={tracker}
          />
          {foundLabel ? <FoundTime label={foundLabel} timestamp={job.firstSeenAt} /> : null}
        </span>
        <span>{job.roleLevel} · {job.workplace}</span>
        {compensationAndSponsorship ? <span>{compensationAndSponsorship}</span> : null}
      </div>
      <JobActions job={job} tracker={tracker} />
    </article>
  );
}
