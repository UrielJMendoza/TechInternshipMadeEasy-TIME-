"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { JobCardData } from "./job-types";
import { SavedSearches } from "./SavedSearches";
import { Icon } from "./Icon";
import { JobActions } from "./JobActions";
import { PersonalJobEditor, TrackerExport } from "./TrackerTools";
import { isPersonal, matchesTracker, publicJobIds, STATUS_OPTIONS, type SavedJobStatus, type TrackedJob } from "@/lib/tracker";
import { JobCard } from "./JobCard";
import { CompareJobs } from "./CompareJobs";
import { readSavedJobs, writeSavedJobs, useSavedJobs } from "./saved-store";
import { FollowUps, SavedWorkflow, useWorkflows, workflowFor } from "./SavedWorkflow";

const subscribeToHydration = () => () => {};
const getClientHydrationSnapshot = () => true;
const getServerHydrationSnapshot = () => false;

export function SavedJobs() {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    getClientHydrationSnapshot,
    getServerHydrationSnapshot,
  );
  const jobs = useSavedJobs();
  const [query, setQuery] = useState("");
  const [stage, setStage] = useState<SavedJobStatus | "all">("all");
  const workflows = useWorkflows();
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [refreshMessage, setRefreshMessage] = useState("");
  const savedIds = publicJobIds(jobs).join(",");
  useEffect(() => {
    if (!savedIds) return;
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 20_000);
    void (async () => {
      try {
        const updates = new Map<string, JobCardData | null>();
        const ids = savedIds.split(",");
        let live = true;
        for (let start = 0; start < ids.length; start += 100) {
          const response = await fetch("/api/saved/refresh", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: ids.slice(start, start + 100) }), signal: controller.signal,
          });
          if (!response.ok) throw new Error("Refresh failed");
          const data = await response.json() as { mode: string; items: { requestedId: string; job: JobCardData | null }[] };
          live &&= data.mode === "live" || data.mode === "deferred";
          for (const item of data.items) updates.set(item.requestedId, item.job);
        }
        if (controller.signal.aborted) return;
        const merged = new Map<string, TrackedJob>();
        for (const saved of readSavedJobs()) {
          if (isPersonal(saved)) { merged.set(saved.id, saved); continue; }
          const fresh = updates.get(saved.id);
          const next = fresh ? { ...fresh, legacyIds: [...new Set([saved.id, ...(saved.legacyIds ?? []), ...(fresh.legacyIds ?? [])])] } : saved;
          const previous = merged.get(next.id);
          merged.set(next.id, previous && !isPersonal(previous) ? { ...next, legacyIds: [...new Set([...(previous.legacyIds ?? []), ...(next.legacyIds ?? [])])] } : next);
        }
        // An older backup copy can simply predate a role, so only live data
        // shows that one has left the feed.
        setUnavailable(live ? [...updates].filter(([, job]) => !job).map(([id]) => id) : []);
        setRefreshMessage(writeSavedJobs([...merged.values()])
          ? live ? "" : "Showing the last available listing details. Live updates are temporarily unavailable."
          : "Details could not be saved in this browser. Your existing saves are unchanged.");
      } catch { if (active) setRefreshMessage("Listing details could not be refreshed. Your saved jobs and notes are still here."); }
      finally { clearTimeout(timer); }
    })();
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [savedIds]);

  // Saved cards only exist after local storage is available, so the browser
  // may have already tried to jump to a follow-up before its target existed.
  useEffect(() => {
    if (!hydrated || !window.location.hash.startsWith("#listing-")) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [hydrated]);

  function showAll() {
    setStage("all");
    setQuery("");
  }

  const entries = jobs.map(job => ({ job, workflow: workflowFor(workflows, job.id, job.legacyIds) }));
  const stages = [{ value: "all", label: "All jobs" } as const, ...STATUS_OPTIONS];
  const visible = entries.filter(({ job, workflow }) =>
    (stage === "all" || stage === workflow.status) && matchesTracker(job, workflow, query));
  function count(status: SavedJobStatus | "all") {
    return status === "all" ? entries.length : entries.filter(item => item.workflow.status === status).length;
  }

  return (
    <>
      <div className="tracker-tools">
        <a className="export-job" href="/practice"><Icon name="plane" size={16} />Practice interview</a>
        {!!jobs.length && <TrackerExport entries={entries} />}
        <PersonalJobEditor onSave={showAll} />
      </div>
      {!hydrated ? <div className="saved-loading" aria-label="Loading saved jobs"><span /><span /><span /></div> : (
        <div className="tracker-body">
          {jobs.length === 0 ? (
            <section className="saved-empty">
              <div className="folder-art" aria-hidden="true"><span><Icon name="check" size={30} /></span></div>
              <h2>Build your shortlist</h2>
              <p>Save a role on Timley or add one you found elsewhere. Track applications, interviews and follow-ups here.</p>
              <a className="apply" href="/jobs">Browse jobs <Icon name="arrow" /></a>
              <p><a className="text-link" href="/practice">Or practice interview answers in 10 minutes</a></p>
            </section>
          ) : (
            <section className="saved-results" aria-label="Application tracker">
              <div role="group" aria-label="Filter by application status" className="stage-tabs">
                {stages.map(({ value, label }) => (
                  <button key={value} type="button" data-stage={value} aria-pressed={stage === value} onClick={() => setStage(value)}>
                    <span>{count(value)}</span>{label}
                  </button>
                ))}
              </div>
              <div className="tracker-filter">
                <label>
                  <Icon name="search" />
                  <input type="search" value={query} autoComplete="off" aria-label="Search saved jobs and notes"
                    placeholder="Search jobs and notes" onChange={event => setQuery(event.target.value)} />
                </label>
                <select className="stage-picker" aria-label="Filter by application status" value={stage}
                  onChange={event => setStage(event.target.value as SavedJobStatus | "all")}>
                  {stages.map(({ value, label }) => (
                    <option key={value} value={value}>{label} ({count(value)})</option>
                  ))}
                </select>
                <p aria-live="polite">{visible.length} of {jobs.length} {jobs.length === 1 ? "job" : "jobs"}</p>
              </div>
              <div className="shortcuts">
                <FollowUps onOpenJob={showAll} />
              </div>
              {!visible.length && <p className="no-entries" role="status">No jobs match. <button type="button" className="text-link" onClick={showAll}>Show all jobs</button></p>}
              {savedIds && refreshMessage ? <p className="saved-refresh-note" role="status">{refreshMessage}</p> : null}
              <CompareJobs entries={visible} unavailable={unavailable} />
              <div className="tracker-list">
                {visible.map(({ job, workflow }) => (
                  <div className="saved-job-entry" key={job.id} data-stage={workflow.status}>
                    {unavailable.includes(job.id) ? <p className="saved-availability">No longer in the current feed. Check the employer page for availability.</p> : null}
                    {isPersonal(job) ? (
                      <article className="job-card personal-job" id={"listing-" + job.id} aria-label={job.title}>
                        <span className="company-logo" aria-hidden="true"><span className="logo-initials">{job.company[0].toUpperCase()}</span></span>
                        <div className="job-primary">
                          <h3>{job.title}</h3>
                          <p className="job-company"><span>{job.company}</span>{job.location && <> · {job.location}</>}</p>
                        </div>
                        <div className="job-facts"><PersonalJobEditor job={job} /></div>
                        <JobActions job={job} tracker />
                      </article>
                    ) : <JobCard job={job} tracker returnTo="/saved" />}
                    <SavedWorkflow legacyIds={job.legacyIds} jobId={job.id} jobTitle={job.title + " at " + job.company} personal={isPersonal(job)} />
                  </div>
                ))}
              </div>
            </section>
          )}
          <SavedSearches />
        </div>
      )}
    </>
  );
}
