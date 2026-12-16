import { SiteHeader } from "@/app/components/SiteHeader";
import { SiteFooter } from "@/app/components/SiteFooter";
import { pageMetadata } from "@/lib/site";
import { Daily } from "./Daily";

export const metadata = pageMetadata({
  title: "Daily internship and new-grad job matches · Timley",
  description: "Review five internship or new-grad openings at a time. Choose your field, location and work style, then save jobs to your free tracker.",
  path: "/today",
});

export default function TodayPage() {
  return (
    <main id="main-content">
      <SiteHeader active="today" />
      <div className="content-shell picks-shell">
        <section className="picks-hero">
          <div className="sunrise" aria-hidden="true"><i /><b /><span /></div>
          <h1>Your daily picks</h1>
          <p>Five at a time. Save what fits and skip the rest.</p>
          <a className="hero-inbox-link" href="/inbox">Or see what’s new since your last check <span aria-hidden="true">→</span></a>
        </section>
        <Daily />
      </div>
      <SiteFooter />
    </main>
  );
}
