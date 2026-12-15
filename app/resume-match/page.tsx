import { SiteHeader } from "@/app/components/SiteHeader";
import { SiteFooter } from "@/app/components/SiteFooter";
import { Icon } from "@/app/components/Icon";
import { pageMetadata } from "@/lib/site";
import { getPublicJobsByIds, getPublicJobsSnapshot } from "@/lib/jobs/live";
import { Match } from "./Match";
import "./match.css";
import "../practice/practice.css";

export const metadata = pageMetadata({
  title: "Free résumé match and interview prep for students · Timley",
  description: "Compare your résumé to an internship or job description, find relevant project examples, revise bullets and prepare for interviews. Everything runs in your browser.",
  path: "/resume-match",
});

export default async function ResumeMatch({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const { job } = await searchParams;
  const id = typeof job === "string" && /^job_[a-f0-9]{8,64}$/.test(job) ? job : "";
  const listing = id ? (await getPublicJobsByIds([id], await getPublicJobsSnapshot())).get(id) : null;
  return <main id="main-content">
    <SiteHeader active="match" />
    <div className="content-shell match-shell">
      <section className="match-hero">
        <div>
          <span><Icon name="sparkle" /> Application prep</span>
          <h1>Résumé match</h1>
          <p>See which skills appear in both texts, refine your strongest examples and practice for the interview.</p>
        </div>
        <div className="match-art" aria-hidden="true">
          <i /><i /><span><Icon name="check" size={34} /></span>
        </div>
      </section>
      <Match role={listing ? listing.title + " at " + listing.company : ""}
        description={listing ? [listing.summary, ...(listing.requirements ?? [])].filter(Boolean).join("\n").slice(0,30000) : ""}
        link={listing ? "/jobs/" + listing.id : ""} />
      <div className="match-help">
        <h2>How to use a résumé match</h2>
        <p>Start with the employer’s actual posting. Look for responsibilities you can demonstrate through classes, campus jobs or personal projects. Describe what you did and the result. Only add a skill if you can explain how you used it.</p>
        <p>Timley checks common skill names, aliases and any extra terms you enter. A mention can be optional or out of context. Check each source line. Employers use their own criteria, and this tool can’t predict interview odds.</p>
      </div>
    </div>
    <SiteFooter />
  </main>;
}
