"use client";

import type { JobCardData } from "./job-types";
import { CompanyLogo } from "./CompanyLogo";
import { FoundTime, Recency } from "./Recency";
import { JobActions } from "./JobActions";
import { payLabel, placeLabel, roleLabel } from "./job-format";
import { jobDetailHref } from "@/lib/navigation/job-return-path";

type JobCardProps = {
  job: JobCardData;
  tracker?: boolean;
  returnTo?: string;
  featured?: boolean;
  /** One line of an employer's block, which already shows the logo and name. */
  grouped?: boolean;
  onPreview?: (id: string) => void;
};

export function JobCard({ job, tracker = false, returnTo = "/jobs", featured, grouped, onPreview }: JobCardProps) {
  const titleId = `job-${job.id}-title`;
  const cardId = `listing-${job.id}`;
  const compensation = payLabel(job);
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
  return (
    <article className={grouped ? "job-card job-line" : "job-card"} id={cardId} aria-labelledby={titleId}>
      {!grouped && <CompanyLogo company={job.company} domain={job.companyDomain} />}
      <div className="job-primary">
        <a className="job-card-link" href={jobDetailHref(job.id, `${returnTo}#${cardId}`)}>
          <h3 id={titleId}>
            {showNewBadge && !featured ? <span className="new-dot" title="Found in the last 24 hours"><span className="sr-only">New, found in the last 24 hours: </span></span> : null}
            {job.title}
          </h3>
        </a>
        {job.titleIncomplete ? (
          <span className="job-title-note">Title shortened by the source</span>
        ) : null}
        {job.eligibilityNeedsReview ? <span className="job-title-note">Check graduate eligibility with employer</span> : null}
        {job.possiblyClosed ? <span className="job-title-note stale-note">Posted 60+ days ago, may be closed</span> : null}
        {!grouped && <p className="job-company">
          <span>{job.company}</span>
          <span className="listing-place" title={job.location}>{placeLabel(job.location)}</span>
        </p>}
      </div>
      {grouped && <span className="listing-place" title={job.location}>{placeLabel(job.location)}</span>}
      {featured ? <>
        <div className="listing-tags">
          <span>{roleLabel(job)}</span>
          {compensation && <span className="rate-badge">{compensation}</span>}
          {sponsorship && <span>{sponsorship}</span>}
        </div>
        {recency}
      </> : <div className="job-facts" aria-label="Job details">
        <span className="role-stack">
          <span>{roleLabel(job)}</span>
          {compensation && <span className="rate-badge">{compensation}</span>}
          {sponsorship && <span className="visa-note">{sponsorship}</span>}
        </span>
        <span className="recency-stack">
          {recency}
          {foundLabel ? <FoundTime label={foundLabel} timestamp={job.firstSeenAt} /> : null}
        </span>
      </div>}
      <JobActions job={job} tracker={tracker} onPreview={onPreview} />
    </article>
  );
}
