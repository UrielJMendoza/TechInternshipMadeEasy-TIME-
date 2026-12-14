import type { Metadata } from "next";
import { JobCard } from "@/app/components/JobCard";
import { JsonLd } from "@/app/components/JsonLd";
import { PopularCompanyRail } from "@/app/components/PopularCompanyRail";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { getFeedStats, getNewThisWeek, getNewestPostedJobs, getPopularCompanies } from "@/lib/jobs";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";
import { siteJsonLd } from "@/lib/seo/structured-data";
import { pageMetadata, SITE_DESCRIPTION, SITE_TITLE } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  path: "/",
});

function count(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

export default async function Home() {
  const snapshot = await getPublicJobsSnapshot();
  const stats = getFeedStats({ snapshot });
  const week = getNewThisWeek({ snapshot, perDay: 1 });
  const recentJobs = getNewestPostedJobs({ limit: 60, snapshot });
  const featuredCompanies = new Set<string>();
  const newestJobs = recentJobs.filter((job) => {
    if (featuredCompanies.has(job.company)) return false;
    featuredCompanies.add(job.company);
    return true;
  }).slice(0, 6);
  const popularCompanies = getPopularCompanies({ limit: 30, snapshot });

  return (
    <main id="main-content">
      <JsonLd data={siteJsonLd()} />
      <SiteHeader active="home" />

      <section className="home-intro" aria-labelledby="home-title">
        <div className="home-intro-copy">
          <div className="home-counts">
            <a href="/jobs">{count(stats.activeJobs)} listings</a>
            <a href="/internships/new">{count(week.total)} new this week <span aria-hidden="true">↗</span></a>
          </div>
          <h1 id="home-title">Internships and <span className="role-name">new-grad jobs,</span> <span>newest first.</span></h1>
          <p>Find your next role, <a href="/autofill">autofill applications</a> and track your progress. No account needed.</p>
          <form className="home-search" action="/jobs" method="get" role="search">
            <label className="sr-only" htmlFor="home-job-search">Search internships and new-grad jobs</label>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="10.5" cy="10.5" r="7" /><path d="m16 16 5 5" />
            </svg>
            <input
              id="home-job-search"
              name="q"
              type="search"
              placeholder="Search title, company, location, or keyword"
              autoComplete="off"
            />
            <button type="submit">Search jobs</button>
          </form>
          <nav className="home-shortcuts" aria-label="Popular searches">
            <a href="/jobs">Browse all jobs</a>
            <a href="/jobs?level=internship">Internships</a>
            <a href="/jobs?level=new-grad">New grad</a>
            <a href="/jobs?remote=true">Remote</a>
            <a href="/internships">By field or state</a>
          </nav>
        </div>
      </section>

      <PopularCompanyRail companies={popularCompanies} />

      <section className="feed-preview" aria-labelledby="newest-listings-title">
        <div className="section-heading">
          <h2 id="newest-listings-title">Newest listings</h2>
          <a href="/jobs">View all {count(stats.activeJobs)}</a>
        </div>
        <div className="job-list">
          {newestJobs.map((job) => <JobCard job={job} key={job.id} returnTo="/" />)}
        </div>
      </section>

      <div className="content-shell home-next">
        <div>
          <h2>Get new listings in your feed</h2>
          <p>Follow the roles you care about in your RSS reader, Slack, Discord or email.</p>
        </div>
        <a className="apply" href="/alerts">Set up free alerts</a>
      </div>
      <SiteFooter />
    </main>
  );
}
