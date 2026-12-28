import { ListingEarnings } from "@/app/components/Pay";
import { payLabel, placeLabel, roleLabel } from "@/app/components/job-format";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompanyLogo } from "@/app/components/CompanyLogo";
import { JsonLd } from "@/app/components/JsonLd";
import { FOUND_TIME_HINT, Recency } from "@/app/components/Recency";
import { ReportListing } from "@/app/components/ReportListing";
import { JobActions } from "@/app/components/JobActions";
import { ShareLink } from "@/app/components/ShareLink";
import { BackLink, RelatedJobLink } from "@/app/components/ReturnPath";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { Icon } from "@/app/components/Icon";
import { companySlug, relatedJobs } from "@/lib/jobs";
import { getPublicJobsSnapshot, getPublicJobsByIds } from "@/lib/jobs/live";
import { breadcrumbJsonLd, jobPostingJsonLd } from "@/lib/seo/structured-data";

type JobDetailProps = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({ params }: JobDetailProps): Promise<Metadata> {
  const [{ id }, snapshot] = await Promise.all([params, getPublicJobsSnapshot()]);
  const job = (await getPublicJobsByIds([id], snapshot)).get(id);
  const title = job ? `${job.title} at ${job.company} · Timley` : "Job not found · Timley";
  const description = metaDescription(job?.summary ?? (job
    ? `${job.roleLevel} role: ${job.title} at ${job.company} in ${job.location}. Review the listing and apply on the employer website.`
    : "This Timley job is no longer available in the current feed."));
  const canonical = job ? `/jobs/${encodeURIComponent(job.id)}` : undefined;

  return {
    title,
    description,
    alternates: canonical ? { canonical } : undefined,
    robots: job ? undefined : { index: false, follow: true },
    openGraph: { type: "website", url: canonical, siteName: "Timley", locale: "en_US", title, description, images: [] },
    twitter: { card: "summary", title, description, images: [] },
  };
}

/** Keep search snippets within the length search engines display. */
function metaDescription(value: string, maxLength = 160): string {
  const text = value.replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const boundary = cut.lastIndexOf(" ");
  return `${(boundary > maxLength * 0.6 ? cut.slice(0, boundary) : cut).replace(/[\s,.;:]+$/, "")}…`;
}

function formatCheckedAt(value: string): string | null {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(date);
}

export default async function JobDetailPage({ params }: JobDetailProps) {
  const [{ id }, snapshot] = await Promise.all([params, getPublicJobsSnapshot()]);
  const job = (await getPublicJobsByIds([id], snapshot)).get(id);

  if (!job) {
    notFound();
  }

  const dateSource = job.freshnessKind === "posted"
    ? "Verified employer date"
    : job.freshnessKind === "reported"
      ? "Source-reported date"
      : "First observed by Timley";
  const lastCheckedLabel = job.lastCheckedAt ? formatCheckedAt(job.lastCheckedAt) : null;
  const pay = payLabel(job);
  const visa = job.sponsorship === "Confirmed" ? "Support confirmed"
    : job.sponsorship ?? (job.listedRestriction ? `${job.listedRestriction}, according to the source` : undefined);
  const missing = [
    !job.compensation && "pay",
    job.workplace === "Not confirmed" && "work style",
    !visa && "visa sponsorship",
  ].filter(Boolean) as string[];
  const similar = relatedJobs(job.id, snapshot);
  const jobPosting = jobPostingJsonLd(job);
  const slug = companySlug(job.company);
  const companyPath = slug ? `/internships/${slug}` : null;

  return (
    <main id="main-content">
      <JsonLd data={breadcrumbJsonLd([
        { name: "Timley", path: "/" },
        { name: "Jobs", path: "/jobs" },
        { name: `${job.title} at ${job.company}`, path: `/jobs/${encodeURIComponent(job.id)}` },
      ])} />
      {jobPosting ? <JsonLd data={jobPosting} /> : null}
      <SiteHeader active="jobs" />
      <div className="detail-shell">
        <BackLink />
        <article className="detail-card">
          <div className="detail-top">
            <CompanyLogo company={job.company} domain={job.companyDomain} size="detail" priority />
            <div className="detail-title">
              <div className="job-meta">
                {companyPath ? <a className="company-link" href={companyPath}>{job.company}</a> : <span>{job.company}</span>}
              </div>
              {/* Keep "Co-op" on one line; browsers break after a hyphen. */}
              <h1>{job.title.split(/(co-ops?)/i).map((part, index) => index % 2 ? <span className="nowrap" key={index}>{part}</span> : part)}</h1>
            </div>
            <JobActions job={job} detail />
            <div className="detail-summary">
              <dl className="detail-key-facts">
                <div><dt>Location</dt><dd>{job.location.split("; ").join(", or ")}</dd></div>
                <div><dt>Role</dt><dd>{roleLabel(job)}</dd></div>
                {pay ? <div><dt>Pay</dt><dd>{pay}</dd></div> : null}
                {job.deadline ? <div><dt>Apply by</dt><dd><time dateTime={job.deadline}>{new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(job.deadline))}</time></dd></div> : null}
                {visa ? <div><dt>Visa sponsorship</dt><dd>{visa}</dd></div> : null}
                <div><dt>Date</dt><dd><Recency kind={job.freshnessKind} label={job.freshnessLabel} timestamp={job.postedAt ?? job.firstSeenAt} precision={job.postedAtPrecision} /></dd></div>
              </dl>
              {missing.length ? <p className="detail-unknown">
                Not in the listing: {new Intl.ListFormat("en-US").format(missing)}. Check the employer’s page.
              </p> : null}
            </div>
          </div>

          <div className="detail-body">
            <div className="detail-copy">
              {job.payScale && <ListingEarnings key={job.id} scale={job.payScale} />}
              <h2>About this role</h2>
              <p>{job.summary ?? `Timley has only the basics for this one. ${job.company}’s page has the full description, requirements and closing date.`}</p>
              {job.compensation && !pay ? <p>Pay, as the source wrote it: {job.compensation}</p> : null}
              {job.requirements?.length ? <><h2>From the employer’s requirements</h2><ul>{job.requirements.map(requirement=><li key={requirement}>{requirement}</li>)}</ul></> : null}
              <a className="autofill-tip" href="/autofill" target="_blank" rel="noopener noreferrer">
                <Icon name="form" size={24} />
                <span><strong>Set up application autofill</strong>Reuse your contact info, links and education. Review and submit on the employer’s site.</span>
                <Icon name="outbound" />
              </a>
              <a className="match-entry" href={"/resume-match?job=" + encodeURIComponent(job.id)}>
                <Icon name="check" /> Match your résumé to this role <Icon name="arrow" size={16} />
              </a>
              <h2>Before you apply</h2>
              <ul>
                {job.eligibilityNeedsReview ? <li>The discovery source lists this as an early-career opportunity. Timley has not confirmed the qualifying graduate or experience requirements; check them with the employer.</li> : null}
                {job.compensation ? <li>The pay shown here comes from the listing. Confirm it with the employer.</li> : null}
                <li>After you apply, come back and choose “Yes, I applied” to add this job to your tracker.</li>
              </ul>
            </div>
            <aside className="detail-aside" aria-label="Listing details">
              <h2>About this listing</h2>
              {job.foundLabel ? (
                <div className="detail-fact"><span>Found by Timley</span><strong title={FOUND_TIME_HINT}><time dateTime={job.firstSeenAt}>{job.foundLabel}</time></strong></div>
              ) : null}
              <div className="detail-fact"><span>Date source</span><strong>{dateSource}</strong></div>
              {job.possiblyClosed ? (
                <div className="detail-fact"><span>Status</span><strong className="stale-note">Posted 60+ days ago, may be closed</strong></div>
              ) : null}
              {job.titleIncomplete ? (
                <div className="detail-fact"><span>Title</span><strong>Source title is shortened</strong></div>
              ) : null}
              {job.team && job.team !== "Other" ? <div className="detail-fact"><span>Field</span><strong>{job.team}</strong></div> : null}
              {job.degrees?.length ? <div className="detail-fact"><span>Degrees mentioned</span><strong>{job.degrees.join(", ")}</strong></div> : null}
              {job.evidenceUrl && job.evidenceCheckedAt ? <p className="direct-note">Employer details checked {formatCheckedAt(job.evidenceCheckedAt)}. <a href={job.evidenceUrl} target="_blank" rel="noopener noreferrer">Review the employer source</a>.</p> : null}
              {lastCheckedLabel && job.lastCheckedAt ? (
                <div className="detail-fact">
                  <span>Feed last checked</span>
                  <strong><time dateTime={job.lastCheckedAt}>{lastCheckedLabel}</time></strong>
                </div>
              ) : null}
              {job.possibleRepost ? (
                <p className="direct-note">The source-reported date is newer than Timley’s first observation. It may reflect a repost or a source update.</p>
              ) : null}
              <p className="direct-note">Apply opens the employer’s website in a new tab.</p>
              {companyPath ? <p className="direct-note"><a href={companyPath}>See every open role at {job.company}</a>.</p> : null}
              <ShareLink path={`/jobs/${encodeURIComponent(job.id)}`} title={`${job.title} at ${job.company}`} campaign="job" label="Share this job" />
              <ReportListing jobId={job.id} />
            </aside>
          </div>
        </article>
        {similar.length > 0 && <section className="related-jobs" aria-labelledby="related-title">
          <h2 id="related-title">Similar openings</h2>
          <div>
            {similar.map(match => (
              <RelatedJobLink key={match.id} jobId={match.id}>
                <CompanyLogo company={match.company} domain={match.companyDomain} />
                <span>{match.company}</span>
                <Icon name="arrow" />
                <strong>{match.title}</strong>
                <small>{placeLabel(match.location)}</small>
              </RelatedJobLink>
            ))}
          </div>
        </section>}
      </div>
      <SiteFooter />
    </main>
  );
}
