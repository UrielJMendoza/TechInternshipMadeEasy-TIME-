"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { FeedUpdate, type FeedTime } from "./FeedUpdate";
import { searchLabel } from "@/lib/inbox";
import { Icon } from "./Icon";
import { SearchInput } from "./SearchInput";
import { SaveSearch } from "./SavedSearches";
import { ShareLink } from "./ShareLink";
import { CompanyLogo } from "./CompanyLogo";
import { JobCard } from "./JobCard";
import { useJobPreview } from "./JobPreview";
import type { JobCardData, JobFilters } from "./job-types";

type JobsExplorerProps = {
  initialTime: FeedTime;
  initialJobs: JobCardData[];
  initialCursor: string | null;
  initialFilters: JobFilters;
  initialQuery: string;
  total: number;
  termOptions: string[];
  heading?: string;
  alternatives?: Array<{ label: string; href: string; total: number }>;
  majorOptions: Array<{
    id: JobFilters["major"];
    label: string;
    niches: Array<{ id: string; label: string }>;
  }>;
};

function number(value: number) {
  return new Intl.NumberFormat("en-US").format(value);
}

type CompanyJobGroup = {
  key: string;
  company: string;
  items: JobCardData[];
};

function groupAdjacentCompanies(jobs: JobCardData[]): CompanyJobGroup[] {
  const groups: CompanyJobGroup[] = [];

  for (const job of jobs) {
    const previous = groups.at(-1);
    if (previous?.company === job.company) {
      previous.items.push(job);
    } else {
      groups.push({
        key: `${job.company}\u001f${job.id}`,
        company: job.company,
        items: [job],
      });
    }
  }

  return groups;
}

/** Longer blocks start with this many roles, so one employer cannot fill the page. */
const ROLES_SHOWN = 3;

type Results = FeedTime & {
  items: JobCardData[];
  total: number;
  nextCursor: string | null;
  alternatives: NonNullable<JobsExplorerProps["alternatives"]>;
};

function payLabel(pay: string) {
  return searchLabel("pay=" + pay);
}

export function JobsExplorer({
  initialTime,
  initialJobs,
  initialCursor,
  initialFilters,
  initialQuery,
  total,
  majorOptions,
  termOptions,
  heading,
  alternatives: initialAlternatives = [],
}: JobsExplorerProps) {
  const form = useRef<HTMLFormElement>(null);
  const [time, setTime] = useState(initialTime);
  const [alternatives, setAlternatives] = useState(initialAlternatives);
  const [jobs, setJobs] = useState(initialJobs);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [totalCount, setTotalCount] = useState(total);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [paginationStatus, setPaginationStatus] = useState("");
  const [major, setMajor] = useState<JobFilters["major"]>(initialFilters.major);
  const [niche, setNiche] = useState(initialFilters.niche);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [openCompanyGroups, setOpenCompanyGroups] = useState<Set<string>>(
    () => new Set(),
  );
  const activeMajor = majorOptions.find((option) => option.id === major) ?? majorOptions[0];
  const companyGroups = useMemo(() => groupAdjacentCompanies(jobs), [jobs]);
  const returnPath = initialQuery ? `/jobs?${initialQuery}` : "/jobs";
  // On a company page every role belongs to one employer, so show them all.
  const shorten = companyGroups.length > 1;
  const visibleJobs = useMemo(() => companyGroups.flatMap(group =>
    !shorten || openCompanyGroups.has(group.key) ? group.items : group.items.slice(0, ROLES_SHOWN)),
  [companyGroups, openCompanyGroups, shorten]);
  const { showPreview, dialog } = useJobPreview(visibleJobs, returnPath);
  const cacheKey = `timley:results:${returnPath}`;
  // Coming back to a role that starts folded: open its employer's block first.
  const revealListing = useEffectEvent((id: string) => {
    const group = companyGroups.find(({ items }) => items.slice(ROLES_SHOWN).some(job => job.id === id));
    if (!group) return;
    setOpenCompanyGroups(current => new Set(current).add(group.key));
    requestAnimationFrame(() => document.getElementById("listing-" + id)?.scrollIntoView({ block: "center" }));
  });
  useEffect(() => {
    if (!window.location.hash.startsWith("#listing-")) return;
    let frame = requestAnimationFrame(() => revealListing(window.location.hash.slice(9)));
    try {
      const stored = JSON.parse(sessionStorage.getItem(cacheKey) ?? "null");
      if (!stored || stored.query !== initialQuery || Date.now() - stored.savedAt > 10 * 60_000 ||
          !Array.isArray(stored.jobs) || stored.jobs.length > 720 || !stored.jobs.every((job: JobCardData) =>
            typeof job?.id === "string" && typeof job.title === "string" && typeof job.company === "string" &&
            typeof job.applyUrl === "string" && job.applyUrl.startsWith("https://"))) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        setJobs(stored.jobs);
        setCursor(typeof stored.cursor === "string" ? stored.cursor : null);
        setTotalCount(typeof stored.total === "number" ? stored.total : total);
        setOpenCompanyGroups(new Set(Array.isArray(stored.open) ? stored.open : []));
        frame = requestAnimationFrame(() => window.scrollTo(0, Math.max(0, Number(stored.scrollY) || 0)));
      });
    } catch { /* Fresh server results remain available when session storage is blocked. */ }
    return () => cancelAnimationFrame(frame);
  }, [cacheKey, initialQuery, total]);

  function preserveResults(event: MouseEvent<HTMLElement>) {
    const target = event.target instanceof Element ? event.target.closest('a[href^="/jobs/"]') : null;
    if (!target) return;
    try {
      if (jobs.length > 720) { sessionStorage.removeItem(cacheKey); return; }
      const keys = Object.keys(sessionStorage).filter(key => key.startsWith("timley:results:"));
      for (const key of keys.slice(0, Math.max(0, keys.length - 5))) sessionStorage.removeItem(key);
      sessionStorage.setItem(cacheKey, JSON.stringify({query:initialQuery,jobs,cursor,total:totalCount,
        open:[...openCompanyGroups],scrollY:window.scrollY,savedAt:Date.now()}));
    } catch { /* The filtered return URL still works without session storage. */ }
  }

  function refresh(page: Results) {
    if (!Array.isArray(page.items) || !Number.isInteger(page.total)) throw new Error("Invalid job page");
    setJobs(page.items);
    setCursor(page.nextCursor);
    setTotalCount(page.total);
    setTime({ through: page.through, cached: page.cached });
    setAlternatives(page.alternatives ?? []);
    setError("");
    setPaginationStatus("");
    setOpenCompanyGroups(new Set());
  }

  const filterChips = Object.entries(initialFilters).flatMap(([key,value]) => {
    if (!value || value === "all" || key === "sort") return [];
    const params = new URLSearchParams(initialQuery);
    params.delete(key);
    if (key === "major") params.delete("niche");
    if (key === "pay") params.delete("sort");
    const labels: Record<string, string> = {
      pay: payLabel(initialFilters.pay),
      sponsorship: "Confirmed sponsorship", unrestricted: "Hide sponsorship limits", remote: "Remote", fresh: "New in 24 h",
      level: value === "new-grad" ? "New grad" : "Internship",
      major: majorOptions.find(item => item.id === value)?.label ?? "",
      niche: majorOptions.find(item => item.id === initialFilters.major)?.niches.find(item => item.id === value)?.label ?? "",
    };
    const label = labels[key] || String(value).replace(/-/g, " ");
    return [{key,label,href:params.size ? `/jobs?${params}` : "/jobs"}];
  });
  const [extraCount, setExtraCount] = useState(() =>
    [initialFilters.term, initialFilters.remote, initialFilters.sponsorship, initialFilters.unrestricted].filter(Boolean).length);
  const activeAdvancedFilterCount = extraCount + Number(major !== "all") + Number(niche !== "all");
  function countExtras() {
    if (!form.current) return;
    const selected = new FormData(form.current);
    setExtraCount(["term", "remote", "sponsorship", "unrestricted"].filter(name => selected.get(name)).length);
  }
  const hasActiveFilters = Boolean(
    initialFilters.pay ||
    initialFilters.q ||
    initialFilters.company ||
    initialFilters.term ||
    initialFilters.location ||
    initialFilters.remote ||
    initialFilters.sponsorship ||
    initialFilters.unrestricted ||
    initialFilters.fresh ||
    initialFilters.source ||
    initialFilters.level !== "all" ||
    initialFilters.major !== "all" ||
    initialFilters.niche !== "all"
  );

  function levelHref(level: JobFilters["level"]) {
    const params = new URLSearchParams(initialQuery);
    if (level === "all") params.delete("level");
    else params.set("level", level);
    params.delete("cursor");
    const query = params.toString();
    return query ? `/jobs?${query}` : "/jobs";
  }

  function freshHref() {
    const params = new URLSearchParams(initialQuery);
    if (initialFilters.fresh) params.delete("fresh");
    else params.set("fresh", "true");
    params.delete("cursor");
    const query = params.toString();
    return query ? `/jobs?${query}` : "/jobs";
  }

  function toggleCompanyGroup(groupKey: string) {
    setOpenCompanyGroups((current) => {
      const next = new Set(current);
      if (next.has(groupKey)) next.delete(groupKey);
      else next.add(groupKey);
      return next;
    });
  }

  async function loadResults(from?: string): Promise<Results> {
    const params = new URLSearchParams(initialQuery);
    params.delete("cursor");
    if (from) params.set("cursor", from);
    const response = await fetch(`/api/jobs?${params}`, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error("Unable to refresh jobs");
    return await response.json() as Results;
  }

  async function loadMore() {
    if (!cursor || loading) return;
    setLoading(true);
    setError("");
    setPaginationStatus("");
    try {
      const params = new URLSearchParams(initialQuery);
      params.set("cursor", cursor);
      const response = await fetch(`/api/jobs?${params.toString()}`, {signal: AbortSignal.timeout(15_000)});
      if (response.status === 409) {
        const problem = (await response.json()) as { code?: string };
        if (problem.code !== "CURSOR_REFRESH_REQUIRED") {
          throw new Error("Unable to refresh jobs");
        }
        // The feed changed since these results loaded. Load them again up to
        // the same place, plus the page the student just asked for.
        const latest = await loadResults();
        for (let pages = 1; latest.nextCursor && latest.items.length <= jobs.length && pages < 20; pages += 1) {
          const next = await loadResults(latest.nextCursor);
          latest.items.push(...next.items);
          latest.nextCursor = next.nextCursor;
        }
        refresh(latest);
        setPaginationStatus(`Results updated because the feed changed. Showing ${number(latest.items.length)} of ${number(latest.total)}.`);
        return;
      }
      if (!response.ok) throw new Error("Unable to load more jobs");
      const page = (await response.json()) as {
        items: JobCardData[];
        nextCursor: string | null;
        total: number;
      };
      setJobs((current) => {
        const known = new Set(current.map((job) => job.id));
        return [...current, ...page.items.filter((job) => !known.has(job.id))];
      });
      setCursor(page.nextCursor);
      setTotalCount(page.total);
    } catch {
      setError("We couldn’t load the next page. Your current results are still here. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  // Level links also work without JS. On an ordinary click, keep edits the
  // student has made to the search fields since the results last loaded.
  function submit(event: FormEvent<HTMLFormElement> | MouseEvent<HTMLAnchorElement>) {
    if (!form.current) return;
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(form.current)) {
      if (typeof value === "string" && value.trim()) params.set(key, value.trim());
    }
    if ("button" in event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      const link = event.currentTarget;
      const key = link.classList.contains("fresh-toggle") ? "fresh" : "level";
      const next = new URL(link.href).searchParams.get(key);
      if (next) params.set(key, next);
      else params.delete(key);
    }
    if (!params.has("pay") || params.get("pay") === "listed") params.delete("sort");
    event.preventDefault();
    window.location.assign(params.size ? "/jobs?" + params : "/jobs");
  }

  return (
    <>
      <section className="filters-panel" aria-label="Job filters">
        {heading && <h1>{heading}</h1>}
        <div className="level-tabs" aria-label="Role level">
          <a onClick={submit} className={initialFilters.level === "all" ? "selected" : undefined} href={levelHref("all")} aria-current={initialFilters.level === "all" ? "page" : undefined}>All</a>
          <a onClick={submit} className={initialFilters.level === "internship" ? "selected" : undefined} href={levelHref("internship")} aria-current={initialFilters.level === "internship" ? "page" : undefined}>Internships</a>
          <a onClick={submit} className={initialFilters.level === "new-grad" ? "selected" : undefined} href={levelHref("new-grad")} aria-current={initialFilters.level === "new-grad" ? "page" : undefined}>New grad</a>
          <a
            className={`fresh-toggle${initialFilters.fresh ? " selected" : ""}`}
            href={freshHref()}
            onClick={submit}
            aria-current={initialFilters.fresh ? "true" : undefined}
            title="Listings Timley found in the last 24 hours"
          >
            New in 24 h
          </a>
        </div>

        <form id="find-jobs" className="filter-form" action="/jobs" method="get" ref={form} onSubmit={submit}>
          {initialFilters.level !== "all" && <input type="hidden" name="level" value={initialFilters.level} />}
          {initialFilters.company && <input type="hidden" name="company" value={initialFilters.company} />}
          {initialFilters.source && <input type="hidden" name="source" value={initialFilters.source} />}
          {initialFilters.fresh && <input type="hidden" name="fresh" value="true" />}
          <SearchInput field="q" initial={initialFilters.q} />
          <SearchInput field="location" initial={initialFilters.location} />
          <button
            className="mobile-filter-toggle"
            type="button"
            aria-expanded={filtersOpen}
            aria-controls="job-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <span>Filters ({activeAdvancedFilterCount})</span>
            <Icon name={filtersOpen ? "close" : "filters"} />
          </button>
          <button className="filter-submit" type="submit">Search <Icon name="search" size={18} /></button>
          <div
            className={`advanced-filters${filtersOpen ? " is-open" : ""}`}
            id="job-filters"
          >
            <label className="filter-field major-field">
              <span className="field-label">Major</span>
              <select
                name="major"
                value={major === "all" ? "" : major}
                onChange={(event) => {
                  setMajor((event.target.value || "all") as JobFilters["major"]);
                  setNiche("all");
                }}
              >
                {majorOptions.map((option) => (
                  <option key={option.id} value={option.id === "all" ? "" : option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field niche-field">
              <span className="field-label">Specialization</span>
              <select
                name="niche"
                value={niche === "all" ? "" : niche}
                onChange={(event) => setNiche(event.target.value || "all")}
                disabled={activeMajor.id === "all"}
              >
                {activeMajor.niches.map((option) => (
                  <option key={option.id} value={option.id === "all" ? "" : option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field term-field">
              <span className="field-label">Term in title</span>
              <select name="term" defaultValue={initialFilters.term} onChange={countExtras}>
                <option value="">Any term</option>
                {[...new Set([...termOptions, initialFilters.term])].filter(Boolean).map(term =>
                  <option key={term} value={term}>{term.charAt(0).toUpperCase() + term.slice(1).replace("-", " ")}</option>
                )}
              </select>
            </label>
            <div className="search-switches">
              <label><input type="checkbox" name="remote" value="true" defaultChecked={initialFilters.remote} onChange={countExtras} />
                <span>Remote only<small>Work from anywhere the employer allows</small></span>
              </label>
              <label><input type="checkbox" name="sponsorship" value="true" defaultChecked={initialFilters.sponsorship} onChange={countExtras} />
                <span>Confirmed sponsorship<small>Only jobs with explicit visa support</small></span>
              </label>
              <label><input type="checkbox" name="unrestricted" value="true" defaultChecked={initialFilters.unrestricted} onChange={countExtras} />
                <span>Hide sponsorship limits<small>Skip roles that rule out sponsorship or require US citizenship</small></span>
              </label>
            </div>
            <div className="filter-actions">
              <a href="/jobs">Clear all</a>
              <button type="submit">Apply filters</button>
            </div>
          </div>
        </form>
        <div className="pay-controls">
          <label><Icon name="money" size={18} />
            <select name="pay" form="find-jobs" aria-label="Minimum starting pay"
              defaultValue={initialFilters.pay} onChange={() => form.current?.requestSubmit()}>
              <option value="">Any pay</option>
              <option value="listed">Pay listed</option>
              {(["hour", "year"] as const).map(unit => {
                const values = (unit === "hour" ? [15, 20, 25, 30, 40, 50] : [50000, 60000, 75000, 90000, 100000, 125000])
                  .map(n => unit + "-" + n);
                if (initialFilters.pay.startsWith(unit + "-") && !values.includes(initialFilters.pay)) values.push(initialFilters.pay);
                return <optgroup key={unit} label={unit === "hour" ? "Hourly minimum" : "Annual minimum"}>
                  {[unit, ...values].map(value => <option key={value} value={value}>{payLabel(value)}</option>)}
                </optgroup>;
              })}
            </select>
          </label>
          {initialFilters.pay && initialFilters.pay !== "listed" &&
            <label>
              <select name="sort" form="find-jobs" aria-label="Sort results"
                defaultValue={initialFilters.sort} onChange={() => form.current?.requestSubmit()}>
                <option value="">Newest first</option>
                <option value="pay">Highest pay</option>
              </select>
            </label>}
          <a href={initialFilters.level === "all" ? "/pay" : "/pay?level=" + initialFilters.level}>
            Pay guide <Icon name="arrow" size={15} />
          </a>
        </div>
        {filterChips.length ? <nav className="active-filter-chips" aria-label="Active filters">
          {filterChips.map(chip=><a key={chip.key} href={chip.href} aria-label={`Remove ${chip.label} filter`}>{chip.label} <span aria-hidden="true">×</span></a>)}
          <a href="/jobs">Clear all</a>
        </nav> : null}
      </section>

      <section className="results-section" aria-labelledby="results-title" onClickCapture={preserveResults}>
        <div className="results-heading">
          <div>
            <h2 id="results-title">{initialFilters.sort === "pay" ? "Highest starting pay" : hasActiveFilters ? "Filtered jobs" : "Newest jobs"}</h2>
            <p>{number(totalCount)} matching {totalCount === 1 ? "job" : "jobs"}</p>
            <FeedUpdate<Results> url={"/api/jobs?" + initialQuery} time={time} apply={refresh}
              paused={loading || jobs.length > 36 || openCompanyGroups.size > 0} protectResults />
          </div>
          <div className="results-tools">
            {initialQuery && <SaveSearch query={initialQuery} />}
            <a className="text-link" href={initialQuery ? `/alerts?search=1&${initialQuery}` : "/alerts"}>Get job alerts</a>
            <ShareLink path={returnPath} title="Jobs on Timley" campaign="search" label="Share search" />
          </div>
        </div>

        {jobs.length > 0 ? (
          <div className="job-list">
            {companyGroups.map((group, index) => {
              const open = !shorten || openCompanyGroups.has(group.key);
              const extra = shorten ? group.items.length - ROLES_SHOWN : 0;
              const headingId = `company-group-${index}-heading`;
              const moreId = `company-group-${index}-more`;
              const line = (job: JobCardData) =>
                <JobCard job={job} key={job.id} grouped returnTo={returnPath} onPreview={showPreview} />;
              return (
                // A company can recur across recency groups, so these are
                // named groups rather than duplicate region landmarks.
                <div className="company-job-group" role="group" aria-labelledby={headingId} key={group.key}>
                  <CompanyLogo company={group.company} domain={group.items[0].companyDomain} />
                  <div className="company-group-heading">
                    <h3 id={headingId}>{group.company}</h3>
                    {group.items.length > 1 && <span>{group.items.length} roles</span>}
                  </div>
                  <div className="company-group-jobs">
                    {group.items.slice(0, shorten ? ROLES_SHOWN : undefined).map(line)}
                    {extra > 0 && <div id={moreId} hidden={!open}>{group.items.slice(ROLES_SHOWN).map(line)}</div>}
                    {extra > 0 && <button
                      className="company-group-more"
                      type="button"
                      aria-expanded={open}
                      aria-controls={moreId}
                      onClick={() => toggleCompanyGroup(group.key)}
                    >
                      {open ? "Show fewer" : `Show ${extra} more`}
                      <span className="sr-only"> at {group.company}</span>
                      <Icon name="down" size={15} />
                    </button>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="search-empty">
            <h3>No jobs match those filters yet.</h3>
            {alternatives.length ? (
              <>
                <p>Change one filter to see open roles. The rest of your search stays the same.</p>
                <div className="nearby-searches">
                  {alternatives.map(result =>
                    <a href={result.href} key={result.href}>
                      <span>{result.label}</span>
                      <strong>{number(result.total)} {result.total === 1 ? "job" : "jobs"}</strong>
                      <Icon name="arrow" size={17} />
                    </a>)}
                </div>
              </>
            ) : <p>Try a shorter search or remove a filter. You can also save this search to check for new openings in your inbox.</p>}
            <a className="text-link" href="/jobs">Clear filters</a>
          </div>
        )}

        {dialog}
        <div className="load-more-wrap">
          {error && <p className="load-error" role="alert">{error}</p>}
          {cursor ? (
            <button className="load-more" type="button" onClick={loadMore} disabled={loading}>
              {loading ? "Loading…" : "Load more jobs"}
            </button>
          ) : jobs.length > 0 ? (
            <p className="end-of-feed">You’ve reached the end of these results.</p>
          ) : null}
          <p className="pagination-note" aria-live="polite">
            {paginationStatus || `Showing ${number(jobs.length)} of ${number(totalCount)} · Results load 36 at a time`}
          </p>
        </div>
      </section>
    </>
  );
}
