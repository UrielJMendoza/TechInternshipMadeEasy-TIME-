import type { Metadata } from "next";
import { SearchInput } from "@/app/components/SearchInput";
import { Icon } from "@/app/components/Icon";
import { FollowUps } from "@/app/components/SavedWorkflow";
import { SavedSearches } from "@/app/components/SavedSearches";
import { HomeFeed } from "@/app/components/HomeFeed";
import { JsonLd } from "@/app/components/JsonLd";
import { PopularCompanyRail } from "@/app/components/PopularCompanyRail";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { getJobTerms, getFeedStats, getNewThisWeek, getNewestPostedJobs, getPopularCompanies } from "@/lib/jobs";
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
  const year = new Date(snapshot.asOf).getUTCFullYear();
  const summer = getJobTerms(snapshot).find(term => term.startsWith("summer-") &&
    Number(term.slice(-4)) >= year + Number(new Date(snapshot.asOf).getUTCMonth() >= 8));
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

      <section className="campus" aria-labelledby="home-title">
        <div className="home-intro">
          <a className="home-counts" href={week.total ? "/internships/new" : "/jobs"}>
            {week.total ? count(week.total) + " new this week" : "Browse student jobs"} <Icon name="arrow" size={15} />
          </a>
          <h1 id="home-title">Internships &amp;<br /><span>new-grad jobs.</span></h1>
          <p>Search <strong>{count(stats.activeJobs)} roles</strong>, <a href="/autofill">autofill applications</a> and track them for free.</p>
          <form className="home-search" action="/jobs" method="get" role="search">
            <SearchInput field="q" home />
            <SearchInput field="location" home />
            <button type="submit">Search jobs</button>
          </form>
          <nav className="home-shortcuts" aria-label="Popular searches">
            {summer ?
              <a href={`/jobs?term=${summer}`}><Icon name="sun" />Summer {summer.slice(-4)}</a>
              : <a href="/jobs?level=internship"><Icon name="briefcase" />Internships</a>}
            <a href="/jobs?remote=true"><Icon name="laptop" />Remote</a>
            <a href="/jobs?level=new-grad"><Icon name="cap" />New grad</a>
            <a className="daily-link" href="/today"><Icon name="sparkle" /> For you</a>
            <a href="/internships">By field or state <Icon name="arrow" size={15} /></a>
          </nav>
        </div>
      </section>

      <div className="content-shell shortcuts">
        <FollowUps compact />
        <SavedSearches compact />
      </div>

      <HomeFeed latest={newestJobs} />

      <PopularCompanyRail companies={popularCompanies} />

      <section className="content-shell student-tools" aria-labelledby="next-step">
        <h2 id="next-step">What’s next?</h2>
        <div>
          <a href="/today">
            <span><Icon name="sun" size={24} /></span>
            <h3>Get my daily picks <Icon name="arrow" /></h3>
            <p>Choose a field and location to review five jobs at a time.</p>
          </a>
          <a href="/resume-match">
            <span><Icon name="document" size={24} /></span>
            <h3>Match my résumé <Icon name="arrow" /></h3>
            <p>Compare skills with a posting and edit your strongest examples.</p>
          </a>
          <a href="/practice">
            <span><Icon name="chat" size={24} /></span>
            <h3>Practice an interview <Icon name="arrow" /></h3>
            <p>Rehearse three answers and take your notes with you.</p>
          </a>
        </div>
      </section>
      <SiteFooter />
    </main>
  );
}
