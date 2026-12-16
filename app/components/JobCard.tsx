"use client";

import type { JobCardData } from "./job-types";
import { Icon } from "./Icon";
import { CompanyLogo } from "./CompanyLogo";
import { FoundTime, Recency } from "./Recency";
import { JobActions } from "./JobActions";
import { jobDetailHref } from "@/lib/navigation/job-return-path";

type JobCardProps = {
  job: JobCardData;
  tracker?: boolean;
  returnTo?: string;
  featured?: boolean;
  onPreview?: (id: string) => void;
};

export function JobCard({ job, tracker = false, returnTo = "/jobs", featured, onPreview }: JobCardProps) {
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
  // Saved jobs keep the flag from when they were saved, so only fresh feeds show it.
  const showNewBadge = Boolean(job.isNew) && !tracker;
  const foundLabel = tracker ? undefined : job.foundLabel;

  const recency = (
    <Recency kind={job.freshnessKind} label={job.freshnessLabel}
      timestamp={job.postedAt ?? job.firstSeenAt} precision={job.postedAtPrecision} recalculate={tracker} />
  );
  const logo = <CompanyLogo company={job.company} domain={job.companyDomain} />;

  return (
    <article className="job-card" id={cardId} aria-labelledby={titleId}>
      {featured ? (
        <div className="employer">
          {logo}
          <div><strong>{job.company}</strong>{recency}</div>
        </div>
      ) : logo}
      <div className="job-primary">
        <a className="job-card-link" href={jobDetailHref(job.id, `${returnTo}#${cardId}`)}>
          <h3 id={titleId}>
            {showNewBadge && !featured ? <span className="new-badge">New<span className="sr-only">, found in the last 24 hours:</span></span> : null}
            {job.title}
          </h3>
        </a>
        {job.titleIncomplete ? (
          <span className="job-title-note">Source title appears shortened</span>
        ) : null}
        {job.eligibilityNeedsReview ? <span className="job-title-note">Check graduate eligibility with employer</span> : null}
        {job.possiblyClosed ? <span className="job-title-note stale-note">Posted 60+ days ago, may be closed</span> : null}
        {featured ? <p className="listing-place"><Icon name="pin" size={16} />{job.location}</p> : <p className="job-company">
          <span>{job.company}</span>
          <span aria-hidden="true">·</span>
          <span>{job.location}</span>
        </p>}
      </div>
      {featured ? <div className="listing-tags">
        <span>{job.roleLevel}</span>
        {job.workplace !== "Not confirmed" && <span>{job.workplace}</span>}
        {compensation && <span className="rate-badge">{compensation}</span>}
        {sponsorship && <span>{sponsorship}</span>}
      </div> : <div className="job-facts" aria-label="Job details">
        <span className="recency-stack">
          {recency}
          {foundLabel ? <FoundTime label={foundLabel} timestamp={job.firstSeenAt} /> : null}
        </span>
        <span>{job.roleLevel}{job.workplace !== "Not confirmed" && " · " + job.workplace}</span>
        {compensation && <span className="rate-badge">{compensation}</span>}
        {sponsorship && <span>{sponsorship}</span>}
      </div>}
      <JobActions job={job} tracker={tracker} onPreview={onPreview} />
    </article>
  );
}
