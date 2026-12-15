import type { Metadata } from "next";
import { SiteFooter } from "@/app/components/SiteFooter";
import { SiteHeader } from "@/app/components/SiteHeader";
import { Inbox } from "./Inbox";

export const metadata: Metadata = {
  title: "New since your last check · Timley",
  description: "Roles Timley found since you last reviewed your saved searches, with three to open first. Stored only in this browser.",
  alternates: { canonical: "/inbox" },
  robots: { index: false, follow: true },
};

export default function InboxPage() {
  return (
    <main id="main-content">
      <SiteHeader active="today" />
      <div className="content-shell picks-shell">
        <section className="picks-hero inbox-hero">
          <h1>New since your last check</h1>
          <p>Every saved search in one list. Open the top three, save what fits, dismiss the rest.</p>
        </section>
        <Inbox />
      </div>
      <SiteFooter />
    </main>
  );
}
