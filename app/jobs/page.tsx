import type { Metadata } from "next";
import { JobsExplorer } from "@/app/components/JobsExplorer";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { broaderSearches, getJobTerms, JOB_MAJOR_OPTIONS, parseFilters, queryJobs, serializeFilters } from "@/lib/jobs";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";
import { pageMetadata } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: "Newest jobs, grouped by company · Timley",
  description: "Find internships and new-grad jobs by starting pay, season, major, location and work style. No account required.",
  path: "/jobs",
});

type JobsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function JobsPage({ searchParams }: JobsPageProps) {
  const filters = parseFilters(await searchParams);
  const snapshot = await getPublicJobsSnapshot();
  const now = new Date().toISOString();
  const page = queryJobs(filters, { limit: 36, snapshot, now });

  return (
    <main id="main-content">
      <SiteHeader active="jobs" />
      <div className="jobs-shell">
        <JobsExplorer
          key={serializeFilters(filters) || "all-jobs"}
          heading="Find jobs"
          initialTime={{ through: snapshot.fallbackCapturedAt ?? snapshot.asOf, cached: !!snapshot.fallbackCapturedAt }}
          initialJobs={page.items}
          initialCursor={page.nextCursor}
          termOptions={getJobTerms(snapshot)}
          initialFilters={filters}
          initialQuery={serializeFilters(filters)}
          total={page.total}
          alternatives={page.total ? [] : broaderSearches(filters, snapshot, now)}
          majorOptions={JOB_MAJOR_OPTIONS.map((major) => ({
            ...major,
            niches: major.niches.map((niche) => ({ ...niche })),
          }))}
        />
      </div>
      <SiteFooter />
    </main>
  );
}
