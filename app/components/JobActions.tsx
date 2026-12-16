"use client";

import { useState } from "react";
import { sameListing, STATUS_OPTIONS, type TrackedJob } from "@/lib/tracker";
import { Icon } from "./Icon";
import { useSavedJobs } from "./saved-store";
import { removeTrackedJob, trackJob, useWorkflows, workflowFor } from "./SavedWorkflow";

export function JobActions({ job, detail = false, tracker = false, onPreview }: {
  job: TrackedJob;
  detail?: boolean;
  tracker?: boolean;
  onPreview?: (id: string) => void;
}) {
  const jobs = useSavedJobs();
  const saved = jobs.find(item => sameListing(item, job));
  const workflows = useWorkflows();
  const workflow = saved && workflowFor(workflows, saved.id, saved.legacyIds);
  const tracked = workflow && workflow.status !== "saved";
  const [prompt, setPrompt] = useState<"apply" | "remove" | "">("");
  const [error, setError] = useState("");
  const role = job.title + " at " + job.company;
  const status = STATUS_OPTIONS.find(item => item.value === workflow?.status)?.label;
  const linkLabel = tracked ? "View" : detail ? "Apply now" : "Apply";

  function done(success: boolean) {
    setError(success ? "" : "Could not update your tracker. Check your browser storage and try again.");
    if (success) setPrompt("");
  }

  function toggleSaved() {
    if (!saved) done(trackJob(job, "saved"));
    else if (tracker || tracked || workflow?.note || workflow?.followUp || workflow?.appliedOn ||
      saved.legacyIds?.some(id => id !== saved.id && workflows[id])) setPrompt("remove");
    else done(removeTrackedJob(saved));
  }

  return (
    <>
      <div className={detail ? "detail-actions" : "job-actions"}>
        {onPreview && (
          <button type="button" className="preview-trigger" aria-haspopup="dialog" title="Quick view"
            aria-label={`Quick view of ${role}`} onClick={() => onPreview(job.id)}>
            <Icon name="preview" /> <span>Quick view</span>
          </button>
        )}
        {tracked && !tracker ? (
          <a className="tracked-link" href={`/saved#listing-${saved!.id}`} aria-label={`${status} · View ${role} in tracker`}>
            <Icon name="check" size={16} />{workflow.status === "closed" ? "Closed" : status}
          </a>
        ) : (
          <button
            className={`save-button${saved ? " is-saved" : ""}`}
            type="button"
            aria-label={`${tracker ? "Remove" : saved ? "Saved" : "Save"} ${role}`}
            aria-pressed={tracker ? undefined : !!saved}
            onClick={toggleSaved}
          >
            <Icon name={tracker ? "close" : "bookmark"} />
            <span>{tracker ? "Remove" : saved ? "Saved" : "Save"}</span>
          </button>
        )}
        {job.applyUrl && <a
          className="apply"
          href={job.applyUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${linkLabel} ${tracked ? "" : "for "}${role} on the employer website (opens in a new tab)`}
          onClick={() => { if (!tracked) setPrompt("apply"); }}
          onAuxClick={event => { if (event.button === 1 && !tracked) setPrompt("apply"); }}
        >
          {linkLabel} <Icon name="outbound" size={16} />
        </a>}
      </div>
      {prompt === "apply" && !tracked && (
        <div className="apply-check" role="group" aria-label={`Track application for ${role}`}>
          <span>Did you apply to <strong>{job.company}</strong>?</span>
          <button type="button" onClick={() => done(trackJob(job, "applied"))}><Icon name="check" size={16} />Yes, I applied</button>
          {!saved && <button type="button" onClick={() => done(trackJob(job, "saved"))}>Save for later</button>}
          <button type="button" onClick={() => setPrompt("")}>Dismiss</button>
        </div>
      )}
      {prompt === "remove" && saved && (
        <div className="apply-check remove-check" role="group" aria-label={`Remove ${role}?`}>
          <span>Remove this job, its notes and follow-up?</span>
          <button type="button" onClick={() => done(removeTrackedJob(saved))}>Yes, remove</button>
          <button type="button" onClick={() => setPrompt("")}>Cancel</button>
        </div>
      )}
      {error && <p role="alert" className="storage-error">{error}</p>}
    </>
  );
}
