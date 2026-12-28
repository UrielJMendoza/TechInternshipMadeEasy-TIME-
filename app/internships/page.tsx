import { JsonLd } from "@/app/components/JsonLd";
import { SiteHeader } from "@/app/components/SiteHeader";
import { SiteFooter } from "@/app/components/SiteFooter";
import { getCategoryPages, getCompanyPages, getStatePages } from "@/lib/jobs";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";
import { breadcrumbJsonLd } from "@/lib/seo/structured-data";
import { pageMetadata } from "@/lib/site";

export const metadata = pageMetadata({
  title: "Internships and new-grad jobs by field, state and company · Timley",
  description: "Browse open internships and entry-level jobs across the US by specialization, location or employer. Compare current listing counts and find roles in your field.",
  path: "/internships",
});

export default async function DirectoryPage() {
  const snapshot = await getPublicJobsSnapshot();
  const sections = [
    { heading: "By field", path: "/internships/category/", entries: getCategoryPages({ snapshot }).map(item => ({ ...item, name: item.label })) },
    { heading: "By state", path: "/internships/in/", entries: getStatePages({ snapshot }) },
    { heading: "Companies with the most openings", path: "/internships/", entries: [...getCompanyPages({ snapshot })]
      .sort((a, b) => b.activeJobs - a.activeJobs).slice(0, 24) },
  ];

  return (
    <main id="main-content">
      <JsonLd data={breadcrumbJsonLd([{ name: "Timley", path: "/" }, { name: "Browse internships", path: "/internships" }])} />
      <SiteHeader active="jobs" />
      <section className="page-intro tool-intro">
        <h1>Browse internships and new-grad jobs</h1>
        <p>Choose a field, state or employer to see current listings. Each count includes both internships and new-grad roles. A role can appear in several groups.</p>
        <p className="new-week-links">
          <a className="text-link" href="/internships/new">New this week</a>
          <a className="text-link" href="/jobs?remote=true">Remote jobs</a>
          <a className="text-link" href="/jobs">All jobs</a>
        </p>
      </section>
      <div className="content-shell directory">
        {sections.map(({ heading, path, entries }) => entries.length ? (
          <section key={path}>
            <h2>{heading}</h2>
            <ul>
              {entries.map(item => (
                <li key={item.slug}>
                  <a href={path + item.slug}>{item.name}<span>{item.activeJobs.toLocaleString("en-US")}<span className="sr-only"> openings</span></span></a>
                </li>
              ))}
            </ul>
          </section>
        ) : null)}
      </div>
      <SiteFooter />
    </main>
  );
}
