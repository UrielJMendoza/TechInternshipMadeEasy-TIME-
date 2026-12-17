import type { PopularCompany } from "@/lib/jobs";
import { CompanyLogo } from "./CompanyLogo";

function CompanyList({ companies }: { companies: PopularCompany[] }) {
  return <ul className="employer-index">
    {companies.map(company => (
      <li key={company.name}>
        <a href={`/jobs?company=${encodeURIComponent(company.name)}`}>
          <CompanyLogo company={company.name} domain={company.domain} size="rail" />
          <span>{company.name}</span>
          <small>{company.recentPostings} <span className="sr-only">recent postings</span></small>
        </a>
      </li>
    ))}
  </ul>;
}

export function PopularCompanyRail({ companies }: { companies: PopularCompany[] }) {
  if (!companies.length) return null;
  const show = 8;
  return (
    <section className="company-rail" aria-labelledby="company-rail-title">
      <h2 id="company-rail-title">Companies with recent postings</h2>
      <p>Jobs added in the last 30 days</p>
      <CompanyList companies={companies.slice(0, show)} />
      {companies.length > show && <details>
        <summary>More companies ({companies.length - show})</summary>
        <CompanyList companies={companies.slice(show)} />
      </details>}
    </section>
  );
}
