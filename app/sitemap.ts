import type { MetadataRoute } from "next";
import { getCategoryPages, getCompanyPages, getNewThisWeek, getStatePages } from "@/lib/jobs";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";
import { SITE_URL } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const snapshot = await getPublicJobsSnapshot();
  const jobs = snapshot.jobs.filter(job => job.active && job.eligibilityStatus !== "quarantined");
  const feedUpdatedAt = jobs.reduce<string | undefined>((latest, job) => {
    const updatedAt = job.evidenceCheckedAt ?? job.lastSeenAt;
    return !latest || updatedAt > latest ? updatedAt : latest;
  }, undefined);
  return [
    {
      url: SITE_URL,
      lastModified: feedUpdatedAt,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${SITE_URL}/jobs`,
      lastModified: feedUpdatedAt,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/internships/new`,
      lastModified: getNewThisWeek({ snapshot, perDay: 1 }).newestFirstSeenAt ?? feedUpdatedAt,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/internships`,
      lastModified: feedUpdatedAt,
      changeFrequency: "daily",
      priority: 0.9,
    },
    { url: `${SITE_URL}/pay`, lastModified: feedUpdatedAt, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/resume-match`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/practice`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/today`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE_URL}/autofill`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/alerts`, changeFrequency: "monthly", priority: 0.7 },
    {
      url: `${SITE_URL}/how-it-works`,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    ...getCompanyPages({ snapshot }).map(company => ({
      url: `${SITE_URL}/internships/${company.slug}`,
      lastModified: company.lastSeenAt,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...getCategoryPages({ snapshot }).map(category => ({
      url: `${SITE_URL}/internships/category/${category.slug}`,
      lastModified: category.lastSeenAt,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...getStatePages({ snapshot }).map(state => ({
      url: `${SITE_URL}/internships/in/${state.slug}`,
      lastModified: state.lastSeenAt,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...jobs.map(job => ({
      url: `${SITE_URL}/jobs/${encodeURIComponent(job.id)}`,
      lastModified: job.evidenceCheckedAt ?? job.lastSeenAt,
      changeFrequency: "daily" as const,
      priority: 0.7,
    })),
  ];
}
