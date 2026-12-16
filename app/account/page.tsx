import type { Metadata } from "next";
import { SiteHeader } from "@/app/components/SiteHeader";
import { SiteFooter } from "@/app/components/SiteFooter";
import { Account } from "./Account";

export const metadata: Metadata = {
  title: "Log in or create an account · Timley",
  description: "Take your saved jobs, searches and daily picks to a new device.",
  alternates: { canonical: "/account" },
  robots: { index: false, follow: true },
};

export default function AccountPage() {
  return <main id="main-content">
    <SiteHeader active="account" />
    <div className="account-space"><Account /></div>
    <SiteFooter />
  </main>;
}
