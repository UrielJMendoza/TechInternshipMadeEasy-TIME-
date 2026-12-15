import { Icon } from "@/app/components/Icon";
import { JsonLd } from "@/app/components/JsonLd";
import { SiteHeader } from "@/app/components/SiteHeader";
import { SiteFooter } from "@/app/components/SiteFooter";
import { ShareLink } from "@/app/components/ShareLink";
import { breadcrumbJsonLd } from "@/lib/seo/structured-data";
import { pageMetadata } from "@/lib/site";
import { Profile } from "./Profile";

export const metadata = pageMetadata({
  title: "Free job application autofill for internships and new grads · Timley",
  description: "Save one application profile in your browser. Copy details on any device or use Timley’s Chrome extension to fill common job application fields for free.",
  path: "/autofill",
});

export default function AutofillPage() {
  return (
    <main id="main-content">
      <JsonLd data={breadcrumbJsonLd([{ name: "Timley", path: "/" }, { name: "Application autofill", path: "/autofill" }])} />
      <SiteHeader active="autofill" />
      <section className="page-intro tool-intro fill-intro">
        <div className="fill-illustration" aria-hidden="true">
          <span><Icon name="check" /><i /></span>
          <span><Icon name="check" /><i /></span>
          <span><Icon name="check" /><i /></span>
          <b><Icon name="sparkle" size={35} /></b>
        </div>
        <h1>Job application autofill</h1>
        <p>Paste your résumé once. Fill matching fields, find missing answers and track the job from Chrome.</p>
        <div className="pick-row">
          <a className="apply" download href="/timley-autofill.zip">Download extension (.zip) <span aria-hidden="true">↓</span></a>
          <a className="text-link" href="#setup">Install in Chrome</a>
        </div>
      </section>
      <div className="content-shell profile-layout">
        <Profile />
        <aside className="setup-guide" aria-labelledby="setup">
          <h2 id="setup">Use autofill in Chrome</h2>
          <ol>
            <li>Download and unzip the extension on your computer. Keep the folder somewhere permanent.</li>
            <li>Open <code>chrome://extensions</code> in Chrome. Turn on Developer mode, click <strong>Load unpacked</strong> and select the folder containing <code>manifest.json</code>.</li>
            <li>Keep Timley open. In another tab in the same window, open an employer’s application and select <strong>Timley Autofill</strong> from Extensions.</li>
            <li>Check the site address and choose <strong>Fill selected fields</strong>. Review the whole form, including any remaining questions.</li>
          </ol>
          <p>Managed browsers may block this manual install. You can still copy each field. To uninstall, choose Remove on Chrome’s Extensions page.</p>
          <details>
            <summary>Can Timley submit for me?</summary>
            <p>Autofill alone never submits an application. On supported forms you can choose <strong>Review submission</strong>, check the employer and then select <strong>Submit this application</strong>. This activates the employer’s submit button once. For other forms, submit directly on the site.</p>
            <p>Check the employer’s confirmation before marking a job applied. Choose <strong>Track this job</strong> to open a draft in My jobs. Confirm the title, company and link before saving.</p>
          </details>
          <details>
            <summary>Which fields work?</summary>
            <p>Timley checks visible, empty fields on the main HTTPS page. It skips custom dropdowns, embedded forms, uploads and screening questions. Use Copy when a field doesn’t match or when applying on mobile.</p>
          </details>
          <details>
            <summary>Who can see my details?</summary>
            <p>Your profile stays in this browser on this device. Anyone with access to this browser profile can see it. Avoid shared devices. Clear your profile here or clear Timley’s site data to remove it.</p>
            <p>The extension reads your open Timley tab and the page you activate it on. An employer site can read fields as soon as they’re filled. Only fill sites you trust. The extension never runs in the background.</p>
          </details>
          <a className="match-entry" href="/resume-match">Check your résumé against a job <Icon name="arrow" size={16} /></a>
          <ShareLink path="/autofill" campaign="autofill" title="Free job application autofill · Timley" label="Share this tool" />
        </aside>
      </div>
      <SiteFooter />
    </main>
  );
}
