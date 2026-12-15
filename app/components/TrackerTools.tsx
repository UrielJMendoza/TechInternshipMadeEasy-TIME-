"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { localDay } from "@/lib/follow-up";
import { personalLink, STATUS_OPTIONS, trackerCsv, type PersonalJob, type SavedJobStatus, type SavedJobWorkflow, type TrackedJob } from "@/lib/tracker";
import { readSavedJobs, writeSavedJobs } from "./saved-store";
import { trackJob } from "./SavedWorkflow";
import { Icon } from "./Icon";

export function PersonalJobEditor({ job, onSave }: { job?: PersonalJob; onSave?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    // The extension hands off a draft via the fragment, never a server query.
    // Remove it immediately and require the student to review before saving.
    if (job || !location.hash.startsWith("#add=") || !dialog.current) return;
    const data = new URLSearchParams(location.hash.slice(1, 4096));
    history.replaceState(history.state, "", location.pathname + location.search);
    const form = dialog.current.querySelector("form");
    if (!form) return;
    const title = form.querySelector<HTMLInputElement>('[name="title"]');
    const link = form.querySelector<HTMLInputElement>('[name="link"]');
    if (title) title.value = (data.get("add") ?? "").slice(0, 180);
    if (link) link.value = personalLink(data.get("link") ?? "") ?? "";
    dialog.current.showModal();
  }, [job]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const title = field("title");
    const company = field("company");
    const location = field("location");
    const applyUrl = personalLink(field("link"));
    if (!title || !company) return setError("Enter both the company and the job title.");
    if (applyUrl === null) return setError("Use a complete https:// job link or leave it blank.");
    const entry: PersonalJob = { personal: true, id: job?.id ?? "local_" + crypto.randomUUID(), company, title, location, applyUrl };
    const jobs = readSavedJobs();
    if (jobs.some(item => item.id !== job?.id && item.company.toLowerCase() === company.toLowerCase() && item.title.toLowerCase() === title.toLowerCase()
        && item.location.toLowerCase() === location.toLowerCase() && item.applyUrl === applyUrl)) {
      return setError("This role is already in your tracker.");
    }
    const ok = job
      ? jobs.some(item => item.id === job.id) && writeSavedJobs(jobs.map(item => item.id === job.id ? entry : item))
      : trackJob(entry, field("status") as SavedJobStatus);
    if (!ok) return setError("Could not save. Check your browser storage and try again.");
    dialog.current?.close();
    onSave?.();
  }

  return <>
    <button type="button" className={job ? "edit-job" : "apply add-job"} onClick={() => {
      setError("");
      dialog.current?.querySelector("form")?.reset();
      dialog.current?.showModal();
    }}>
      <Icon name={job ? "edit" : "plus"} size={17} />{job ? "Edit job" : "Add job"}
    </button>
    <dialog className="tracker-dialog" ref={dialog} aria-label={job ? "Edit job" : "Add job"}>
      <form onSubmit={submit} autoComplete="off">
        <div className="dialog-heading">
          <h2>{job ? "Edit job" : "Add a job"}</h2>
          <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" size={22} /></button>
        </div>
        <p>Keep jobs from career fairs, referrals and other sites in this browser.</p>
        <label>Company<input name="company" defaultValue={job?.company} maxLength={120} placeholder="Company name" required /></label>
        <label>Job title<input name="title" defaultValue={job?.title} maxLength={180} placeholder="e.g. Design intern" required /></label>
        <label>Location (optional)<input name="location" defaultValue={job?.location} maxLength={120} placeholder="City or remote" /></label>
        <label>Job link (optional)<input name="link" type="url" defaultValue={job?.applyUrl} maxLength={2048} placeholder="https://" /></label>
        {!job && <label>Status<select name="status" defaultValue="saved">
          {STATUS_OPTIONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select></label>}
        {error && <p className="storage-error" role="alert">{error}</p>}
        <button type="submit" className="apply">{job ? "Save changes" : "Add to tracker"}</button>
      </form>
    </dialog>
  </>;
}

export function TrackerExport({ entries }: { entries: { job: TrackedJob; workflow: SavedJobWorkflow }[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [includeNotes, setIncludeNotes] = useState(false);

  function download() {
    const data = trackerCsv(entries, includeNotes);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([data], { type: "text/csv;charset=utf-8" }));
    link.download = "timley-jobs-" + localDay(new Date()) + ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
    dialog.current?.close();
  }

  return <>
    <button type="button" className="export-job" onClick={() => { setIncludeNotes(false); dialog.current?.showModal(); }}>
      <Icon name="download" />Export
    </button>
    <dialog className="tracker-dialog" ref={dialog} aria-label="Export tracker">
      <div className="dialog-heading">
        <h2>Export tracker</h2>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}><Icon name="close" size={22} /></button>
      </div>
      <p>Download all {entries.length} {entries.length === 1 ? "job" : "jobs"} with links, stages and dates for Excel or Google Sheets.</p>
      <label className="include-notes"><input type="checkbox" checked={includeNotes} onChange={event => setIncludeNotes(event.target.checked)} />Include private notes in the file</label>
      <button type="button" className="apply" onClick={download}><Icon name="download" />Download CSV</button>
    </dialog>
  </>;
}
