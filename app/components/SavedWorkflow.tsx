"use client";

import { calendarEvent, isDay, localDay } from "@/lib/follow-up";
import { Icon } from "./Icon";
import { readSavedJobs, useSavedJobs, writeSavedJobs } from "./saved-store";
import { changeStatus, sameListing, STATUS_OPTIONS, type SavedJobStatus, type SavedJobWorkflow, type TrackedJob } from "@/lib/tracker";
import { useEffect, useState, useSyncExternalStore } from "react";

const STORAGE_KEY = "timley:saved-workflow:v1";
const EMPTY_WORKFLOW: Readonly<Record<string, SavedJobWorkflow>> = Object.freeze({});
const listeners = new Set<() => void>();
let cachedRaw: string | undefined;
let cachedWorkflow: Readonly<Record<string, SavedJobWorkflow>> = EMPTY_WORKFLOW;
let storageListenerAttached = false;

function parseWorkflow(raw: string): Readonly<Record<string, SavedJobWorkflow>> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return EMPTY_WORKFLOW;
    }
    const valid = Object.entries(parsed).flatMap(([jobId, value]) => {
      if (typeof value !== "object" || value === null || Array.isArray(value)) return [];
      const candidate = value as Record<string, unknown>;
      if (
        !STATUS_OPTIONS.some((option) => option.value === candidate.status) ||
        typeof candidate.note !== "string"
      ) {
        return [];
      }
      return [[jobId.slice(0, 128), {
        status: candidate.status as SavedJobStatus,
        appliedOn: isDay(candidate.appliedOn) ? candidate.appliedOn : undefined,
        followUp: isDay(candidate.followUp) ? candidate.followUp : undefined,
        note: candidate.note.normalize("NFKC").slice(0, 500),
      }] as const];
    });
    return Object.freeze(Object.fromEntries(valid));
  } catch {
    return EMPTY_WORKFLOW;
  }
}

function getWorkflowSnapshot(): Readonly<Record<string, SavedJobWorkflow>> {
  if (typeof window === "undefined") return EMPTY_WORKFLOW;
  let raw = "{}";
  try {
    raw = window.localStorage.getItem(STORAGE_KEY) ?? "{}";
  } catch {
    return cachedWorkflow;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedWorkflow = parseWorkflow(raw);
  }
  return cachedWorkflow;
}

function emitChange() {
  for (const listener of listeners) listener();
}

function handleStorage(event: StorageEvent) {
  if (event.key === null || event.key === STORAGE_KEY) {
    cachedRaw = undefined;
    emitChange();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!storageListenerAttached) {
    window.addEventListener("storage", handleStorage);
    storageListenerAttached = true;
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && storageListenerAttached) {
      window.removeEventListener("storage", handleStorage);
      storageListenerAttached = false;
    }
  };
}

function writeWorkflow(workflow: Readonly<Record<string, SavedJobWorkflow>>) {
  const serialized = JSON.stringify(workflow);
  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    return false;
  }
  cachedRaw = serialized;
  cachedWorkflow = workflow;
  emitChange();
  return true;
}

export function useWorkflows() {
  return useSyncExternalStore(subscribe, getWorkflowSnapshot, () => EMPTY_WORKFLOW);
}

export function workflowFor(workflows: ReturnType<typeof useWorkflows>, jobId: string, legacyIds: readonly string[] = []): SavedJobWorkflow {
  return workflows[jobId] ?? legacyIds.map(id => workflows[id]).find(Boolean) ?? { status: "saved", note: "" };
}

export function trackJob(job: TrackedJob, status: SavedJobStatus) {
  const jobs = readSavedJobs();
  const existing = jobs.find(item => sameListing(item, job));
  const target = existing ?? job;
  const workflows = getWorkflowSnapshot();
  const current = workflowFor(workflows, target.id, target.legacyIds);
  // Never move an interview or offer backwards when a second tab confirms an application.
  const next = current.status === "saved" ? changeStatus(current, status, localDay(new Date())) : current;
  if (!existing && !writeSavedJobs([job, ...jobs])) return false;
  if (next !== current && next.status !== "saved" &&
    !writeWorkflow({ ...workflows, [target.id]: next })) {
    if (!existing) writeSavedJobs(jobs);
    return false;
  }
  return true;
}

export function removeTrackedJob(job: TrackedJob) {
  const jobs = readSavedJobs();
  const target = jobs.find(item => item.id === job.id);
  if (!target) return true;
  const remaining = jobs.filter(item => item.id !== target.id);
  if (!writeSavedJobs(remaining)) return false;
  const workflows = { ...getWorkflowSnapshot() };
  const retained = new Set(remaining.flatMap(item => [item.id, ...(item.legacyIds ?? [])]));
  for (const id of [target.id, ...(target.legacyIds ?? [])]) {
    if (!retained.has(id)) delete workflows[id];
  }
  if (writeWorkflow(workflows)) return true;
  writeSavedJobs(jobs);
  return false;
}

export function FollowUps({ compact = false, onOpenJob }: { compact?: boolean; onOpenJob?: () => void }) {
  const jobs = useSavedJobs();
  const workflows = useWorkflows();
  const [today, setToday] = useState(() => localDay(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setToday(localDay(new Date())), 60_000);
    return () => clearInterval(timer);
  }, []);
  const upcoming = jobs.flatMap(job => {
    const { followUp, status } = workflowFor(workflows, job.id, job.legacyIds);
    return followUp && status !== "closed" ? [{ job, followUp }] : [];
  }).sort((a, b) => a.followUp.localeCompare(b.followUp));
  if (!upcoming.length) return null;
  return <section className="follow-ups" aria-label="Your follow-ups">
    <h2>Follow-ups</h2>
    {upcoming.slice(0, compact ? 2 : undefined).map(({ job, followUp }) => {
      const date = new Date(followUp + "T12:00:00").toLocaleDateString("en-US", {
        month: "short", day: "numeric", year: followUp.slice(0, 4) !== today.slice(0, 4) ? "numeric" : undefined,
      });
      return <a key={job.id} href={`/saved#listing-${job.id}`} onClick={event => {
        if (!onOpenJob || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        onOpenJob();
        requestAnimationFrame(() => document.getElementById("listing-" + job.id)?.scrollIntoView({ block: "start" }));
      }}>
        <time dateTime={followUp} className={followUp <= today ? "due" : ""}>
          <Icon name="calendar" size={16} />{followUp === today ? "Today" : followUp < today ? "Overdue · " + date : date}
        </time>
        <span>{job.company} · {job.title}</span>
      </a>;
    })}
    {compact && upcoming.length > 2 && <a className="text-link" href="/saved">All follow-ups</a>}
  </section>;
}

export function SavedWorkflow({ jobId, jobTitle, legacyIds = [], personal = false }: { jobId: string; jobTitle: string; legacyIds?: readonly string[]; personal?: boolean }) {
  const workflows = useWorkflows();
  const workflow = workflowFor(workflows, jobId, legacyIds);
  const otherNotes = [...new Set(legacyIds.filter(id => id !== jobId).map(id => workflows[id]?.note).filter(note => note && note !== workflow.note))];
  const [storageError, setStorageError] = useState("");

  function downloadEvent() {
    if (!workflow.followUp) return;
    const data = calendarEvent(jobId, jobTitle, workflow.followUp);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([data], { type: "text/calendar;charset=utf-8" }));
    link.download = "timley-follow-up-" + workflow.followUp + ".ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
  }

  function update(next: Partial<SavedJobWorkflow>) {
    const latest = getWorkflowSnapshot();
    const saved = writeWorkflow(Object.freeze({
      ...latest,
      [jobId]: { ...workflowFor(latest, jobId, legacyIds), ...next },
    }));
    setStorageError(saved ? "" : "Your browser could not save this change. Please try again after enabling browser storage.");
  }

  const practiceHref = !personal && /^job_[a-f0-9]{8,64}$/.test(jobId)
    ? `/practice?job=${encodeURIComponent(jobId)}`
    : "/practice";

  function handlePracticeClick() {
    if (!personal) return;
    try {
      window.sessionStorage.setItem("timley:practice-handoff:v1", JSON.stringify({ personalJobId: jobId }));
    } catch { /* Practice room still lets the student pick this role from My jobs. */ }
  }

  return (
    <div className="saved-workflow" aria-label={`Application tracking for ${jobTitle}`}>
      {storageError ? <p className="storage-error" role="status">{storageError}</p> : null}
      <label>
        <span>Status</span>
        <select
          value={workflow.status}
          onChange={(event) => {
            const status = event.target.value as SavedJobStatus;
            const { appliedOn } = changeStatus(workflow, status, localDay(new Date()));
            update({ status, appliedOn });
          }}
        >
          {STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
      {workflow.status !== "saved" && <label className="applied-field">
        <span>Applied on</span>
        <input type="date" min="2000-01-01" max={localDay(new Date())} value={workflow.appliedOn ?? ""}
          onChange={event => {
            const value = event.currentTarget.value;
            if (!value || (isDay(value) && value <= localDay(new Date()))) update({ appliedOn: value || undefined });
          }} />
      </label>}
      <div className="date-field">
        <label>
          <span>Follow up on</span>
          <input type="date" min="2000-01-01" max="2099-12-31" value={workflow.followUp ?? ""}
            onChange={event => {
              const value = event.currentTarget.value;
              if (!value || isDay(value)) update({ followUp: value || undefined });
            }} />
        </label>
        {workflow.followUp && <div>
          <button type="button" onClick={downloadEvent}>Add to calendar</button>
          <button type="button" onClick={() => update({ followUp: undefined })}>Clear date</button>
        </div>}
      </div>
      {otherNotes.length ? <details className="saved-previous-notes"><summary>Notes from earlier saved versions</summary>{otherNotes.map(note => <p key={note}>{note}</p>)}</details> : null}
      <label className="saved-note-field">
        <span>Private note</span>
        <textarea
          value={workflow.note}
          maxLength={500}
          rows={2}
          placeholder="Recruiter, interview prep or next step"
          onChange={(event) => update({ note: event.target.value.slice(0, 500) })}
        />
      </label>
      <div className="saved-practice-row">
        <a
          className="practice-tracker-link"
          href={practiceHref}
          aria-label={`Practice interview for ${jobTitle}`}
          onClick={handlePracticeClick}
        >
          <Icon name="plane" size={15} /> Practice interview <Icon name="arrow" size={14} />
        </a>
      </div>
    </div>
  );
}
