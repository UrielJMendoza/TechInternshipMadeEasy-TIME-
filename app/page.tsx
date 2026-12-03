import type { Metadata } from "next";
import { JobCard } from "@/app/components/JobCard";
import { JsonLd } from "@/app/components/JsonLd";
import { PopularCompanyRail } from "@/app/components/PopularCompanyRail";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { getFeedStats, getNewestPostedJobs, getPopularCompanies } from "@/lib/jobs";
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
      <SiteHeader />

      <section className="home-intro" aria-labelledby="home-title">
        <div className="home-intro-copy">
          <h1 id="home-title">Internships and new-grad jobs, newest first</h1>
          <form className="home-search" action="/jobs" method="get" role="search">
            <label className="sr-only" htmlFor="home-job-search">Search internships and new-grad jobs</label>
            <input
              id="home-job-search"
              name="q"
              type="search"
              placeholder="Search title, company, location, or keyword"
              autoComplete="off"
            />
            <button type="submit">Search jobs</button>
          </form>
          <nav aria-label="Quick job picks" className="home-discovery">
            <div className="home-discovery-filters">
              <a href="/jobs?fresh=true"><span className="discovery-dot" aria-hidden="true" /> Found in 24h</a>
              <a href="/jobs?remote=true">Remote roles</a>
              <a href="/jobs?location=CO">Colorado roles</a>
            </div>
            <div className="home-discovery-panels">
              <a href="/internships/new">
                <span className="discovery-kicker">THE WEEKLY ROUNDUP</span>
                <strong>New this week</strong>
                <span className="discovery-description">See fresh finds, grouped by day.</span>
                <span className="discovery-arrow" aria-hidden="true">→</span>
              </a>
              <a href="/alerts">
                <span className="discovery-kicker">FOLLOW YOUR SEARCH</span>
                <strong>Get job alerts</strong>
                <span className="discovery-description">Send matching roles to your RSS reader.</span>
                <span className="discovery-arrow" aria-hidden="true">→</span>
              </a>
            </div>
          </nav>
          <a className="text-link home-intro-link" href="/jobs">Browse all jobs</a>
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

      <SiteFooter />
    </main>
  );
}
