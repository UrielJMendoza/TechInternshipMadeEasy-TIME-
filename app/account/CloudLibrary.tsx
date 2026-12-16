"use client";

import { useState } from "react";
import { MAX_SEARCHES, SEARCHES_KEY, decodeSearches } from "@/lib/inbox";
import { publicJobIds, sameListing } from "@/lib/tracker";
import { useSavedSearchList } from "../components/SavedSearches";
import { readSavedJobs, useSavedJobs, writeSavedJobs } from "../components/saved-store";
import type { JobCardData } from "../components/job-types";
import { refreshAccount, requestAccount, type Session } from "./session";

type Operation = "backup" | "restore" | "clear";

function count(jobs: number, searches: number) {
  return jobs + (jobs === 1 ? " job" : " jobs") + " · " + searches + (searches === 1 ? " search" : " searches");
}

export function CloudLibrary({ session }: { session: Session }) {
  const { user, library, version } = session;
  const ids = publicJobIds(useSavedJobs());
  const searches = useSavedSearchList();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Operation>();
  const empty = !ids.length && !searches.length;

  async function update(action: Operation) {
    if (!user || busy) return;
    setBusy(true);
    setNotice("");
    try {
      if (action === "restore" && library) {
        const current = await requestAccount("read") as Session;
        if (current.user?.id !== user.id || current.version !== version) {
          refreshAccount();
          throw new Error("The backup changed. Check the new details and try again.");
        }
        let items: { job: JobCardData | null }[] = [];
        if (library.ids.length) {
          const res = await fetch("/api/saved/refresh", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids: library.ids }), signal: AbortSignal.timeout(20000),
          });
          if (!res.ok) throw new Error("Couldn’t refresh listings. Your backup is safe.");
          items = (await res.json()).items;
        }
        const jobs = [...readSavedJobs()];
        const before = jobs.length;
        for (const { job } of items) if (job && !jobs.some(item => sameListing(item, job))) jobs.push(job);
        const local = decodeSearches(localStorage.getItem(SEARCHES_KEY));
        const merged = [...new Set([...local, ...library.searches])];
        if (merged.length > MAX_SEARCHES) throw new Error("Make space in My jobs first. You can keep up to 12 searches on this device.");
        if (jobs.length !== before && !writeSavedJobs(jobs)) throw new Error("Enable browser storage and try again.");
        localStorage.setItem(SEARCHES_KEY, JSON.stringify(merged));
        window.dispatchEvent(new Event("timley-searches-change"));
        const missing = items.filter(item => !item.job).length;
        setNotice("Added to this device · " + count(jobs.length - before, merged.length - local.length) +
          (missing ? ". Skipped unavailable listings (" + missing + ")." : ""));
      } else {
        await requestAccount("backup", { id: user.id, version, library: action === "clear" ? null : { ids, searches } });
        setNotice(action === "clear" ? "Backup removed. This browser’s list is unchanged." : "Backup saved to your account.");
        refreshAccount();
      }
    } catch (error) {
      setNotice(error instanceof Error && !(error instanceof DOMException) ? error.message : "Couldn’t finish. Please try again.");
    } finally {
      setBusy(false);
      setConfirm(undefined);
    }
  }

  return <section className="library-box">
    <h2>Saved jobs and searches</h2>
    <p>Back up your Timley bookmarks and search filters to use on another device. Notes, application stages, custom jobs and autofill stay in this browser.</p>
    <div className="library-count"><strong>This browser</strong><span>{count(ids.length, searches.length)}</span></div>
    {library && <>
      <div className="library-count"><strong>Backup</strong><span>{count(library.ids.length, library.searches.length)}</span></div>
      <p>Saved {new Date(library.at).toLocaleString()}</p>
    </>}
    {ids.length > 100 && <p>Backups support up to 100 public jobs.</p>}
    {confirm ? <div className="account-confirm">
      <p>{confirm === "restore" ? "Add missing jobs and searches to this browser? They’ll stay here after you log out. Only do this on a trusted device." :
        confirm === "clear" ? "Permanently remove this backup from your account?" :
        library ? "Replace your previous backup with this browser’s jobs and searches?" : "Save these public job IDs and search filters to your account?"}</p>
      <button disabled={busy} onClick={() => setConfirm(undefined)}>Cancel</button>
      <button disabled={busy} onClick={() => void update(confirm)}>{busy ? "Working…" : confirm === "restore" ? "Add to browser" : confirm === "clear" ? "Remove backup" : "Save backup"}</button>
    </div> : <div className="library-actions">
      {!empty && <button disabled={ids.length > 100} onClick={() => setConfirm("backup")}>{library ? "Update backup" : "Back up now"}</button>}
      {library && <>
        <button onClick={() => setConfirm("restore")}>Restore to device</button>
        <button className="danger" onClick={() => setConfirm("clear")}>Remove backup</button>
      </>}
      {empty && !library && <a href="/jobs">Find jobs to save →</a>}
    </div>}
    {notice && <p className="account-feedback" role="status">{notice}</p>}
  </section>;
}
