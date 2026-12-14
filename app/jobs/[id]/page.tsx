import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompanyLogo } from "@/app/components/CompanyLogo";
import { JsonLd } from "@/app/components/JsonLd";
import { FOUND_TIME_HINT, Recency } from "@/app/components/Recency";
import { ReportListing } from "@/app/components/ReportListing";
import { SaveButton } from "@/app/components/SaveButton";
import { ShareLink } from "@/app/components/ShareLink";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { companySlug } from "@/lib/jobs";
import { getPublicJobsSnapshot, getPublicJobsByIds } from "@/lib/jobs/live";
import { sanitizeJobReturnPath } from "@/lib/navigation/job-return-path";
import { breadcrumbJsonLd, jobPostingJsonLd } from "@/lib/seo/structured-data";

type JobDetailProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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

export default async function JobDetailPage({ params, searchParams }: JobDetailProps) {
  const [{ id }, query, snapshot] = await Promise.all([
    params,
    searchParams,
    getPublicJobsSnapshot(),
  ]);
  const job = (await getPublicJobsByIds([id], snapshot)).get(id);

  if (!job) {
    notFound();
  }

  const compensation = job.compensation?.replace(/[–—]/g, " to ");
  const returnPath = sanitizeJobReturnPath(query.returnTo);
  const dateSource = job.freshnessKind === "posted"
    ? "Verified employer date"
    : job.freshnessKind === "reported"
      ? "Source-reported date"
      : "First observed by Timley";
  const lastCheckedLabel = job.lastCheckedAt ? formatCheckedAt(job.lastCheckedAt) : null;
  const compensationNote = job.compensation
    ? "The listing source reports the compensation shown here. Confirm it on the employer application."
    : "Timley does not have compensation data for this listing. Check the employer application for current terms.";
  const chips = [
    job.location,
    job.roleLevel,
    job.workplace,
    compensation,
    job.sponsorship === "Confirmed" ? "Visa support confirmed" : undefined,
  ].filter(Boolean) as string[];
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
        <a className="back-link" href={returnPath}><span aria-hidden="true">←</span> Back to job results</a>
        <article className="detail-card">
          <div className="detail-top">
            <CompanyLogo company={job.company} domain={job.companyDomain} size="detail" priority />
            <div className="detail-title">
              <div className="job-meta">
                {companyPath ? <a className="company-link" href={companyPath}>{job.company}</a> : <span>{job.company}</span>}
                <Recency kind={job.freshnessKind} label={job.freshnessLabel} timestamp={job.postedAt ?? job.firstSeenAt} precision={job.postedAtPrecision} />
              </div>
              <h1>{job.title}</h1>
              <p>{job.location}{job.team ? ` · ${job.team}` : ""}</p>
            </div>
            <div className="detail-actions">
              <SaveButton job={job} />
              <a className="apply" href={job.applyUrl} target="_blank" rel="noopener noreferrer" aria-label={`Apply now for ${job.title} at ${job.company} on the employer website (opens in a new tab)`}>
                Apply now
              </a>
            </div>
          </div>
          <div className="detail-facts-line" aria-label="Job attributes">
            {chips.map((chip, index) => (
              <span key={chip}>
                {index > 0 ? <i aria-hidden="true">·</i> : null}
                {chip}
              </span>
            ))}
          </div>

          <div className="detail-body">
            <div className="detail-copy">
              <h2>About this opportunity</h2>
              <p>{job.summary ?? "Timley does not have a verified description for this listing. Use “Apply now” to review the complete role details on the employer’s application page."}</p>
              {job.requirements?.length ? <><h2>From the employer’s requirements</h2><ul>{job.requirements.map(requirement=><li key={requirement}>{requirement}</li>)}</ul></> : null}
              <h2>Apply with Timley</h2>
              <p><a className="text-link" href="/autofill" target="_blank" rel="noopener noreferrer">Set up application autofill ↗</a> to reuse your contact details, links and education. Review and submit on the employer’s site.</p>
              <h2>Before you apply</h2>
              <ul>
                {job.eligibilityNeedsReview ? <li>The discovery source lists this as an early-career opportunity. Timley has not confirmed the qualifying graduate or experience requirements; check them with the employer.</li> : null}
                <li>Review the complete requirements and closing date on the employer’s application page.</li>
                <li>{compensationNote}</li>
                <li>Timley keeps your optional autofill profile in this browser.</li>
              </ul>
            </div>
            <aside className="detail-aside" aria-label="Listing details">
              <h2>Listing details</h2>
              <div className="detail-fact"><span>Recency</span><Recency kind={job.freshnessKind} label={job.freshnessLabel} timestamp={job.postedAt ?? job.firstSeenAt} precision={job.postedAtPrecision} /></div>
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
              <div className="detail-fact"><span>Visa sponsorship</span><strong>{job.sponsorship ?? (job.listedRestriction ? `${job.listedRestriction} (listed by source, not confirmed)` : "Not confirmed")}</strong></div>
              {job.deadline ? <div className="detail-fact"><span>Apply by</span><strong><time dateTime={job.deadline}>{new Intl.DateTimeFormat("en-US",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(job.deadline))}</time></strong></div> : null}
              {job.degrees?.length ? <div className="detail-fact"><span>Degrees mentioned</span><strong>{job.degrees.join(", ")}</strong></div> : null}
              {job.evidenceUrl && job.evidenceCheckedAt ? <p className="direct-note">Employer details checked {formatCheckedAt(job.evidenceCheckedAt)}. <a href={job.evidenceUrl} target="_blank" rel="noopener noreferrer">Review the employer source</a>.</p> : null}
              <div className="detail-fact"><span>Role</span><strong>{job.roleLevel}</strong></div>
              <div className="detail-fact"><span>Work style</span><strong>{job.workplace}</strong></div>
              {lastCheckedLabel && job.lastCheckedAt ? (
                <div className="detail-fact">
                  <span>Feed last checked</span>
                  <strong><time dateTime={job.lastCheckedAt}>{lastCheckedLabel}</time></strong>
                </div>
              ) : null}
              <div className="detail-fact"><span>Application</span><strong>Employer website</strong></div>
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
      </div>
      <SiteFooter />
    </main>
  );
}
