import type { Metadata } from "next";
import { SOURCE_REGISTRY } from "@/supabase/functions/ingest/lib/ingest/sourceRegistry";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { JsonLd } from "@/app/components/JsonLd";
import { breadcrumbJsonLd } from "@/lib/seo/structured-data";
import { pageMetadata } from "@/lib/site";

export const metadata: Metadata = pageMetadata({
  title: "How Timley works · Sources, dates, and ranking",
  description: "How Timley finds, verifies, deduplicates, dates, and ranks internships and new-grad jobs.",
  path: "/how-it-works",
});

export default function HowItWorksPage() {
  return (
    <main id="main-content">
      <JsonLd data={breadcrumbJsonLd([{ name: "Timley", path: "/" }, { name: "How it works", path: "/how-it-works" }])} />
      <SiteHeader />
      <article className="method-shell">
        <header className="method-intro">
          <h1>How Timley works</h1>
          <p>
            Timley lists internships and jobs for recent graduates. When you apply, you go directly to the employer’s site.
          </p>
        </header>

        <div className="method-sections">
          <section id="sources">
            <h2>Where jobs come from</h2>
            <p>
              We check employer job boards and community job lists. Each listing names its source.
            </p>
            <ul>{Object.values(SOURCE_REGISTRY).map(source => <li key={source.id}><a href={source.homepage} target="_blank" rel="noopener noreferrer">{source.label}</a></li>)}</ul>
          </section>

          <section>
            <h2>What the date labels mean</h2>
            <dl>
              <div>
                <dt>Posted</dt>
                <dd>The employer listed this date on its job board.</dd>
              </div>
              <div>
                <dt>Reported</dt>
                <dd>A community job list supplied the date. We couldn’t confirm it with the employer.</dd>
              </div>
              <div>
                <dt>Found by Timley</dt>
                <dd>We don’t have a posting date. This is when we first saw the job.</dd>
              </div>
            </dl>
            <p>
              If the date changes after we find a job, we flag it as a possible repost or update.
            </p>
          </section>

          <section>
            <h2>How duplicates are removed</h2>
            <p>
              Two links can point to the same job. We combine them when the employer’s board and job ID match. Jobs with similar titles can still be separate openings.
            </p>
          </section>

          <section>
            <h2>How results are ordered</h2>
            <p>
              We sort by the employer’s posting date when we have it. Otherwise, we use the earlier of the reported date and the day we found the job. Jobs from the same company appear together when they’re about the same age.
            </p>
          </section>

          <section>
            <h2>How eligibility is described</h2>
            <p>
              Some employers use the same title for several experience levels. Check the requirements before you apply. We flag shortened titles and only show pay when a source lists it.
            </p>
          </section>

          <section>
            <h2>Availability and privacy</h2>
            <p>
              If an update fails, we show the last available listings and keep checking for changes. Application statuses and notes stay in this
              browser. Your <a href="/autofill">autofill profile</a> also stays here.
              The optional extension fills fields you select on the employer’s page.
              The employer can read those values immediately. You choose when to submit.
              On compatible forms the extension can click Submit after you confirm the individual application.
            </p>
            <p>
              A <a href="/account">Timley account</a> syncs your <a href="/today">daily picks</a> filters.
              You can also back up public job IDs and saved searches. Restored items stay in this browser
              after logout. Use your account page to delete a backup or your entire account.
              Password accounts use a one-time recovery code. Passkeys stay in your password manager.
            </p>
          </section>
        </div>

        <div className="method-actions">
          <a className="button primary" href="/jobs">Browse jobs</a>
          <a className="text-link" href="/">Back to Timley</a>
        </div>
      </article>
      <SiteFooter />
    </main>
  );
}
