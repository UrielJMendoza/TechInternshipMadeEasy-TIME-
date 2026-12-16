import type { Metadata } from "next";
import { Icon } from "@/app/components/Icon";
import { SavedJobs } from "@/app/components/SavedJobs";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";

export const metadata: Metadata = {
  title: "Application tracker and saved jobs · Timley",
  description: "Jobs you saved locally on this device. No Timley account required.",
  alternates: { canonical: "/saved" },
  robots: {
    index: false,
    follow: true,
  },
};

export default function SavedPage() {
  return (
    <main id="main-content">
      <SiteHeader active="saved" />
      <div className="content-shell saved-shell">
        <section className="tracker-intro">
          <h1>Application tracker</h1>
          <p><Icon name="lock" size={15} />Your tracker and notes stay in this browser. <a href="/account">Back up jobs and searches</a></p>
        </section>
        <SavedJobs />
      </div>
      <SiteFooter />
    </main>
  );
}
