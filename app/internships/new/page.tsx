import type { Metadata } from "next";
import { JobCard } from "@/app/components/JobCard";
import { JsonLd } from "@/app/components/JsonLd";
import { ShareLink } from "@/app/components/ShareLink";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { getCategoryPages, getNewThisWeek, NEW_THIS_WEEK_DAYS } from "@/lib/jobs";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";
import { breadcrumbJsonLd } from "@/lib/seo/structured-data";
import { pageMetadata } from "@/lib/site";

const PATH = "/internships/new";

function count(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

function roles(value: number) {
  return `${count(value)} ${value === 1 ? "role" : "roles"}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const week = getNewThisWeek({ snapshot: await getPublicJobsSnapshot() });
  return pageMetadata({
    title: "New internships and new-grad jobs this week · Timley",
    description: `${roles(week.total)} Timley found in the last ${NEW_THIS_WEEK_DAYS} days, grouped by the day they were found, newest first. Apply on the employer website. No account required.`,
    path: PATH,
  });
}

export default async function NewThisWeekPage() {
  const snapshot = await getPublicJobsSnapshot();
  const week = getNewThisWeek({ snapshot });
  const categories = getCategoryPages({ snapshot })
    .sort((a, b) => b.activeJobs - a.activeJobs || a.slug.localeCompare(b.slug, "en-US"))
    .slice(0, 6);

  return (
    <main id="main-content">
      <JsonLd data={breadcrumbJsonLd([
        { name: "Timley", path: "/" },
        { name: "Jobs", path: "/jobs" },
        { name: "New this week", path: PATH },
      ])} />
      <SiteHeader active="jobs" />
      <section className="page-intro">
        <h1>New internships and new-grad jobs this week</h1>
        <p>
          {`${roles(week.total)} Timley found in the last ${NEW_THIS_WEEK_DAYS} days, newest first. Apply on the employer website.`}
        </p>
        <div className="roundup-actions">
          <ShareLink path={PATH} title="New internships and new-grad jobs this week" campaign="roundup" label="Share this roundup" />
          <a className="text-link" href="/alerts">Get job alerts</a>
        </div>
        <p className="new-week-links">
          <a className="text-link" href="/jobs?fresh=true">New in 24 h</a>
          <a className="text-link" href="/feed.xml">RSS feed</a>
          {categories.map((category) => (
            <a className="text-link" href={`/internships/category/${category.slug}`} key={category.slug}>
              {category.label}
            </a>
          ))}
        </p>
      </section>
      {week.days.length === 0 ? (
        <section className="feed-preview">
          <p>No new roles in the last {NEW_THIS_WEEK_DAYS} days. <a className="text-link" href="/jobs">Browse all jobs</a></p>
        </section>
      ) : week.days.map((day) => (
        <section className="feed-preview" aria-labelledby={`found-${day.date}`} key={day.date}>
          <div className="section-heading">
            <h2 id={`found-${day.date}`}>
              <time dateTime={day.date}>{`Found ${day.label}`}</time>{` · ${roles(day.total)}`}
            </h2>
          </div>
          <div className="job-list">
            {day.items.map((job) => <JobCard job={job} key={job.id} returnTo={PATH} />)}
          </div>
          {day.total > day.items.length ? (
            <p className="new-week-more">
              {`Showing the ${count(day.items.length)} found most recently. `}
              <a className="text-link" href="/jobs">Browse all jobs</a>
            </p>
          ) : null}
        </section>
      ))}
      <SiteFooter />
    </main>
  );
}
