import type { Metadata } from "next";
import { HomeDiscovery } from "@/app/components/HomeDiscovery";
import { Icon } from "@/app/components/Icon";
import { homeHighlights } from "@/lib/jobs/highlights";
import { JsonLd } from "@/app/components/JsonLd";
import { PopularCompanyRail } from "@/app/components/PopularCompanyRail";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { getPopularCompanies } from "@/lib/jobs";
import { getPublicJobsSnapshot } from "@/lib/jobs/live";
import { siteJsonLd } from "@/lib/seo/structured-data";
import { pageMetadata, SITE_DESCRIPTION, SITE_TITLE } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  path: "/",
});

export default async function Home() {
  const snapshot = await getPublicJobsSnapshot();
  const popularCompanies = getPopularCompanies({ limit: 30, snapshot });

  return (
    <main id="main-content">
      <JsonLd data={siteJsonLd()} />
      <SiteHeader active="home" />

      <HomeDiscovery initial={homeHighlights(snapshot)} />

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
