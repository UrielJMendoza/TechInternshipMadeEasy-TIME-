import { PayGuide } from "@/app/components/Pay";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { getPaySummary, parseFilters } from "@/lib/jobs";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Internship pay and new-grad salaries · Timley",
  description: "Compare hourly rates and annual starting salaries from current listings. Estimate internship earnings or monthly pay and find jobs that meet your minimum.",
  path: "/pay",
});

export default async function PayPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { level } = parseFilters(await searchParams);
  const snapshot = await getPublicJobsSnapshot();
  return <main id="main-content">
    <SiteHeader active="pay" />
    <PayGuide initial={getPaySummary(snapshot, level)} level={level} />
    <SiteFooter />
  </main>;
}
