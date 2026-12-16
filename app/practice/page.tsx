import { SiteHeader } from "@/app/components/SiteHeader";
import { SiteFooter } from "@/app/components/SiteFooter";
import { pageMetadata } from "@/lib/site";
import { getPublicJobsByIds, getPublicJobsSnapshot } from "@/lib/jobs/live";
import { compareResume } from "@/lib/resume-match";
import { PracticeRoom } from "./PracticeRoom";
import "./practice.css";

export const metadata = pageMetadata({
  title: "Free interview practice room for students · Timley",
  description: "Practice three behavioral interview questions with a Situation, Task, Action and Result outline, an optional 90-second timer, and reusable notes. Runs privately in your browser.",
  path: "/practice",
});

export default async function PracticePage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const { job } = await searchParams;
  const id = typeof job === "string" && /^job_[a-f0-9]{8,64}$/.test(job) ? job : "";
  const listing = id ? (await getPublicJobsByIds([id], await getPublicJobsSnapshot())).get(id) : null;
  const publicDescription = listing
    ? [listing.summary, ...(listing.requirements ?? [])].filter(Boolean).join("\n").slice(0, 30000)
    : "";
  const roleSkills = publicDescription ? compareResume(publicDescription, "").missing.map((s) => s.name).slice(0, 4) : [];

  return (
    <main id="main-content">
      <SiteHeader active="practice" />
      <div className="content-shell practice-shell">
        <section className="practice-hero">
          <div className="practice-hero-copy">
            <span className="practice-eyebrow">
              <span className="practice-plane-mark" aria-hidden="true" />
              Interview prep
            </span>
            <h1>Interview practice room</h1>
            <p>
              Practice a real answer in ten minutes, see one clear way to strengthen it, try again, and leave with notes you can reuse.
            </p>
          </div>
          <div className="practice-hero-art" aria-hidden="true">
            <div className="art-card">
              <span className="art-line" />
              <span className="art-line short" />
              <span className="art-line" />
              <span className="art-line short" />
            </div>
            <span className="art-plane" />
          </div>
        </section>

        <PracticeRoom
          initialSeed={{
            role: listing ? `${listing.title} at ${listing.company}` : "",
            missingSkills: roleSkills,
          }}
          jobLink={listing ? `/jobs/${listing.id}` : ""}
        />

        <section className="practice-help">
          <h2>How this practice room works</h2>
          <p>
            You do not need prior internships to give strong answers. Use class projects, labs, campus clubs, volunteering, or personal projects to walk through the Situation, Task, Action, and Result.
          </p>
          <p>
            Everything runs in your browser. Your drafts stay in memory unless you opt in to remember them on your device, and nothing is scored or sent to a server.
          </p>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
