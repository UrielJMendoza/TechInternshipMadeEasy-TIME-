"use client";

import { useEffect, useState } from "react";
import type { JobCardData } from "./job-types";
import { JobCard } from "./JobCard";
import { useJobPreview } from "./JobPreview";
import { Icon } from "./Icon";

const fields = [
  { label: "All fields", query: "" },
  { label: "Software", query: "major=computer-science&niche=software-engineering" },
  { label: "Data & ML", query: "major=computer-science&niche=data-ml" },
  { label: "Engineering", query: "major=engineering" },
  { label: "Business", query: "major=business" },
];

type Preview = { items: JobCardData[]; total: number };

export function HomeFeed({ latest }: { latest: JobCardData[] }) {
  const [selected, setSelected] = useState(fields[0]);
  const [previews, setPreviews] = useState<Record<string, Preview>>({});
  const [failed, setFailed] = useState("");
  const { label, query } = selected;
  const preview = previews[query];
  const busy = !!query && !preview && failed !== query;
  const href = query ? "/jobs?" + query : "/jobs";
  const cards = query ? preview?.items : latest;
  const returnTo = query ? href : "/";
  const { showPreview, dialog } = useJobPreview(cards ?? [], returnTo);

  useEffect(() => {
    if (!busy) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/jobs?" + query, { signal: controller.signal });
        if (!response.ok) throw new Error("Could not load jobs");
        const { items, total } = await response.json() as Preview;
        // Show several employers, even when one posts many roles at once.
        const companies = new Set<string>();
        const unique = items.filter(job => {
          if (companies.has(job.company)) return false;
          companies.add(job.company);
          return true;
        });
        if (active) setPreviews(current => ({ ...current, [query]: { items: unique.slice(0, 6), total } }));
      } catch {
        if (active) setFailed(query);
      } finally {
        clearTimeout(timer);
      }
    })();
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [query, busy]);

  return (
    <section className="feed-preview" aria-labelledby="newest-listings-title">
      <div className="section-heading">
        <h2 id="newest-listings-title">Newest listings</h2>
        <a href={href}>{query && preview ? "View all " + preview.total.toLocaleString("en-US") : "Browse all jobs"} <Icon name="arrow" /></a>
      </div>
      <nav className="field-links" aria-label="Preview jobs by field">
        {fields.map(field => (
          <a key={field.label} href={field.query ? "/jobs?" + field.query : "/jobs"}
            aria-current={selected === field ? "true" : undefined}
            onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              setSelected(field);
              setFailed("");
            }}>{field.label}</a>
        ))}
        <a href="/internships">More fields <Icon name="arrow" size={15} /></a>
      </nav>
      <div aria-busy={busy}>
        {busy && <p className="preview-message" role="status">Loading {label} jobs…</p>}
        {query && failed === query && <p className="preview-message" role="alert">
          Couldn’t load the preview. <button type="button" onClick={() => setFailed("")}>Try again</button> or <a href={href}>view all results</a>.
        </p>}
        {cards && (cards.length ?
          <div className="job-list">
            <span role="status" className="sr-only">{label}, {cards.length} listings shown</span>
            {cards.map(job => <JobCard job={job} key={job.id} returnTo={returnTo} featured onPreview={showPreview} />)}
          </div> :
          <p className="preview-message" role="status">No current matches. <a href="/jobs">Browse all jobs</a></p>)}
      </div>
      {dialog}
    </section>
  );
}
