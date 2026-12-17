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
          <h1>Your daily picks</h1>
          <p>Review five jobs at a time. Skipped jobs return tomorrow.</p>
          <a className="hero-inbox-link" href="/inbox">New since your last visit <span aria-hidden="true">→</span></a>
        </section>
        <Daily />
      </div>
      <SiteFooter />
    </main>
  );
}
