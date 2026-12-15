"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "@/app/components/Icon";
import { JobCard } from "@/app/components/JobCard";
import type { JobCardData } from "@/app/components/job-types";
import { readSavedJobs, useSavedJobs } from "@/app/components/saved-store";
import { useSavedSearchList } from "@/app/components/SavedSearches";
import { removeTrackedJob, useWorkflows, workflowFor } from "@/app/components/SavedWorkflow";
import { jobDetailHref } from "@/lib/navigation/job-return-path";
import {
  awayTooLong, dismissJob, inboxSearches, loadInbox, markReviewed, mergeInbox, parseInbox, restoreJob,
  reviewBlock, searchLabel, START_CHOICES, topPicks, undoReviewed,
  type FetchOutcome, type PageRequest, type PageResponse, type ReviewUndo, type SearchResult, type StartDays,
} from "@/lib/inbox";
import { inboxStorageBlocked, readInboxState, updateInbox, useInboxRaw } from "./inbox-store";

type Result = SearchResult<JobCardData>;
type Load = { key: string; results: Result[]; tracked: Set<string> };
type LastAction =
  | { kind: "dismiss"; job: JobCardData }
  | { kind: "save"; job: JobCardData }
  | { kind: "review"; undo: ReviewUndo };

const LOAD_TIMEOUT_MS = 25_000;
// Rendering hundreds of cards at once is slow on phones; the data is already loaded.
const PAGE = 40;
const subscribeNothing = () => () => {};

async function fetchPage(query: string, request: PageRequest, signal: AbortSignal): Promise<FetchOutcome<JobCardData>> {
  const params = new URLSearchParams(query);
  if (request.cursor) params.set("cursor", request.cursor);
  else if (request.since) params.set("since", request.since);
  else params.set("days", String(request.days ?? 1));
  let response: Response;
  try {
    response = await fetch("/api/jobs/new?" + params, { signal });
  } catch (error) {
    if (signal.aborted) throw error;
    return { kind: "error", offline: true };
  }
  if (response.status === 409) return { kind: "conflict" };
  if (!response.ok) return { kind: "error", offline: false };
  const page = await response.json() as PageResponse<JobCardData>;
  if (!Array.isArray(page?.items) || typeof page.coveredThrough !== "string" || typeof page.since !== "string") {
    return { kind: "error", offline: false };
  }
  return { kind: "ok", page };
}

function when(iso: string | null | undefined) {
  if (!iso) return "unknown";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    .format(new Date(iso));
}

const statusText: Record<Result["status"], string> = {
  complete: "Checked",
  partial: "Too many to load. Narrow this search to review all of it",
  failed: "Couldn’t load",
  offline: "You seem to be offline",
  canceled: "Stopped before finishing",
};

export function Inbox() {
  const ready = useSyncExternalStore(subscribeNothing, () => true, () => false);
  return ready ? <InboxWorkspace /> : <p className="picks-loading" role="status">Loading your inbox… <a href="/jobs">Browse all jobs</a></p>;
}

function InboxWorkspace() {
  const saved = useSavedSearchList();
  const queries = useMemo(() => inboxSearches(saved), [saved]);
  const queryKey = queries.join("\n");
  const raw = useInboxRaw();
  const { state, corrupted } = useMemo(() => parseInbox(raw), [raw]);
  const jobs = useSavedJobs();
  const workflows = useWorkflows();
  const trackedNow = useMemo(() => new Set(jobs.flatMap(job => [job.id, ...(job.legacyIds ?? [])])), [jobs]);
  const [loaded, setLoaded] = useState<Load>({ key: "", results: [], tracked: new Set() });
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState("");
  const [last, setLast] = useState<LastAction | null>(null);
  const [showDismissed, setShowDismissed] = useState(false);
  const [visible, setVisible] = useState(PAGE);
  // Back from a job page lands on #listing-<id>; keep that card rendered.
  const [returnTarget] = useState(() => location.hash.startsWith("#listing-") ? location.hash.slice(9) : "");
  const undoRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLHeadingElement>(null);
  const needsStart = queries.some(query => !state.searches[query]) && state.startDays === null;

  const loadKey = needsStart || !queries.length ? "" : `${attempt}\n${queryKey}`;
  const load = loadKey && loaded.key === loadKey
    ? { status: "done" as const, ...loaded }
    : { status: loadKey ? "loading" as const : "idle" as const, results: [] as Result[], tracked: loaded.tracked };
  // Load on open and when searches change. Loading never moves a checkpoint.
  useEffect(() => {
    if (!queries.length || needsStart) return;
    const controller = new AbortController();
    let disposed = false;
    // A timeout aborts the requests but still shows whatever finished.
    const timer = setTimeout(() => controller.abort(), LOAD_TIMEOUT_MS);
    const tracked = new Set(readSavedJobs().flatMap(job => [job.id, ...(job.legacyIds ?? [])]));
    const current = readInboxState();
    void loadInbox(queries, current, fetchPage, controller.signal).then(results => {
      if (disposed) return;
      setLoaded({ key: loadKey, results, tracked });
      const count = mergeInbox(results, readInboxState(), tracked).items.length;
      const failed = results.filter(result => result.status !== "complete").length;
      setMessage(`${count} new ${count === 1 ? "role" : "roles"} across ${results.length} ${results.length === 1 ? "search" : "searches"}.` +
        (failed ? ` ${failed} didn’t finish loading.` : ""));
    }).finally(() => clearTimeout(timer));
    return () => { disposed = true; clearTimeout(timer); controller.abort(); };
  }, [loadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Returning from a job page: scroll back to that card once it exists.
  useEffect(() => {
    if (load.status !== "done" || !location.hash.startsWith("#listing-")) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [load.status]);

  const live = load.results.filter(result => result && queries.includes(result.query));
  const merged = useMemo(() => mergeInbox(live, state, load.tracked), [live, state, load.tracked]);
  const picks = useMemo(() => topPicks(merged.items), [merged.items]);
  const shown = Math.max(visible, merged.items.findIndex(item => item.job.id === returnTarget) + 1);

  // A Save from a card in this inbox gets the same Undo as Dismiss.
  const savedHere = merged.items.filter(item => trackedNow.has(item.job.id)).map(item => item.job.id).join();
  const previousSaved = useRef("");
  useEffect(() => {
    const before = new Set(previousSaved.current.split(",").filter(Boolean));
    previousSaved.current = savedHere;
    const added = savedHere.split(",").filter(id => id && !before.has(id));
    const item = added.length === 1 && merged.items.find(entry => entry.job.id === added[0]);
    if (item) {
      setLast({ kind: "save", job: item.job });
      setMessage(`Saved ${item.job.title} at ${item.job.company} to My jobs.`);
    }
  }, [savedHere]); // eslint-disable-line react-hooks/exhaustive-deps

  const write = useCallback((apply: Parameters<typeof updateInbox>[0]) => {
    const stored = updateInbox(apply, queries);
    return stored;
  }, [queries]);

  function storageNote(stored: boolean) {
    return stored ? "" : " Your browser blocked storage, so this lasts for this visit only.";
  }

  function dismiss(job: JobCardData) {
    const stored = write(current => dismissJob(current, job));
    setLast({ kind: "dismiss", job });
    setMessage(`Dismissed ${job.title} at ${job.company}.` + storageNote(stored));
    requestAnimationFrame(() => undoRef.current?.focus());
  }

  function restore(id: string, title: string) {
    const stored = write(current => restoreJob(current, id));
    setMessage(`Restored ${title}. It shows again if it’s still new and open.` + storageNote(stored));
  }

  function review() {
    let result: ReturnType<typeof markReviewed> | null = null;
    const stored = write(current => {
      result = markReviewed(current, live, queries);
      return result.state;
    });
    const outcome = result as ReturnType<typeof markReviewed> | null;
    if (!outcome) return;
    setLast(outcome.undo.entries.length ? { kind: "review", undo: outcome.undo } : null);
    const through = outcome.undo.entries.map(entry => entry.after.through).sort().at(-1);
    const parts = [];
    if (outcome.undo.entries.length) parts.push(`Marked reviewed through ${when(through)}.`);
    if (outcome.blocked.length) {
      parts.push(outcome.blocked.length === 1
        ? "1 search keeps its place because it didn’t fully load or its data is out of date."
        : `${outcome.blocked.length} searches keep their place because they didn’t fully load or their data is out of date.`);
    }
    setMessage(parts.join(" ") + storageNote(stored));
    requestAnimationFrame(() => listRef.current?.focus());
  }

  function undo() {
    if (!last) return;
    if (last.kind === "dismiss") {
      write(current => restoreJob(current, last.job.id));
      setMessage(`Restored ${last.job.title}.`);
    } else if (last.kind === "review") {
      write(current => undoReviewed(current, last.undo));
      setMessage("Review undone. Those roles are back in your inbox.");
      setAttempt(n => n + 1);
    } else {
      const entry = jobs.find(job => job.id === last.job.id);
      const workflow = entry && workflowFor(workflows, entry.id, entry.legacyIds);
      if (entry && workflow?.status === "saved" && !workflow.note && !workflow.followUp) {
        setMessage(removeTrackedJob(entry) ? `Removed ${last.job.title} from My jobs.` : "Couldn’t update My jobs. Check browser storage.");
      } else setMessage("This job now has a status or note, so it stays in My jobs.");
    }
    setLast(null);
  }

  function setStart(days: StartDays) {
    const stored = write(current => ({ ...current, startDays: days }));
    setMessage(`Your inbox starts with the last ${days === 1 ? "24 hours" : `${days} days`}.` + storageNote(stored));
  }

  const blockedStorage = inboxStorageBlocked();
  const covered = live.map(result => result.coveredThrough).filter(Boolean).sort().at(-1);
  const latestFound = live.map(result => result.latestFoundAt).filter(Boolean).sort().at(-1);
  const fallback = live.some(result => result.freshness === "fallback");
  const quiet = !fallback && live.some(result => result.freshness === "quiet");
  const away = live.some(result => awayTooLong(state, result.query, result.coveredThrough));
  const incomplete = live.filter(result => result.status !== "complete");
  const reviewable = load.status === "done" && live.some(result => !reviewBlock(result));

  if (!queries.length) {
    return <div className="inbox-layout">
      <section className="pick-empty inbox-empty">
        <h2>Save a search to start your inbox</h2>
        <p>Your inbox lists roles Timley found since you last checked your saved searches, and suggests three to open first.</p>
        <div className="pick-row">
          <a className="apply" href="/jobs">Search jobs <Icon name="arrow" /></a>
          <a className="text-link" href="/today">Set up For you</a>
        </div>
      </section>
      <InboxPrivacy />
    </div>;
  }

  return <div className="inbox-layout">
    <div className="inbox-main">
      {corrupted && <p className="pick-notice inbox-warning" role="alert">Some inbox data in this browser couldn’t be read, so it was reset. Your saved jobs and searches are unchanged.</p>}
      {blockedStorage && <p className="pick-notice inbox-warning" role="alert">Your browser blocked storage. The inbox works for this visit, but Timley can’t remember what you reviewed.</p>}

      {needsStart ? <form className="pick-form inbox-start" onSubmit={event => event.preventDefault()}>
        <h2>Where should your inbox start?</h2>
        <p>Pick how far back to look the first time. After that, the inbox shows what’s new since you mark it reviewed.</p>
        <div className="pick-chips" role="group" aria-label="Starting point">
          {START_CHOICES.map(days => <button key={days} type="button" onClick={() => setStart(days)}>
            {days === 1 ? "Last 24 hours" : `Last ${days} days`}
          </button>)}
        </div>
      </form> : <>
        <div className="pick-row inbox-toolbar">
          <p className="inbox-coverage">
            {load.status === "loading" ? `Checking ${queries.length} saved ${queries.length === 1 ? "search" : "searches"}…` :
              covered ? <>Data through <strong><time dateTime={covered}>{when(covered)}</time></strong></> : "Not checked yet"}
          </p>
          <button className="text-link" type="button" disabled={load.status === "loading"} onClick={() => setAttempt(n => n + 1)}>Check again</button>
          <button className="apply" type="button" disabled={!reviewable} onClick={review}
            aria-describedby="review-help"><Icon name="check" size={16} /> Mark reviewed</button>
        </div>
        <p id="review-help" className="inbox-help">
          Marking reviewed moves each fully loaded search forward to the time shown. Nothing moves when you just open this page.
        </p>

        {fallback && <p className="pick-notice inbox-warning" role="alert">
          Timley couldn’t refresh the feed. These results only include roles found through {when(covered)}, so “nothing new” may not be true yet. Your place is kept until fresh data loads.
        </p>}
        {quiet && <p className="pick-notice inbox-warning">
          No new roles have reached Timley since {when(latestFound)}. A source may be delayed, so check again later.
        </p>}
        {away && <p className="pick-notice">You were away more than 7 days. Showing roles found in the last 7 days.</p>}

        {load.status === "done" && <>
          {picks.length > 0 && <section className="inbox-picks" aria-labelledby="picks-title">
            <h2 id="picks-title">Open these first</h2>
            <ol>
              {picks.map(item => <li key={item.job.id}>
                <a href={jobDetailHref(item.job.id, `/inbox#listing-${item.job.id}`)}><strong>{item.job.title}</strong> at {item.job.company}</a>
                <span>{why(item.queries, item.late)}</span>
              </li>)}
            </ol>
          </section>}

          <h2 className="inbox-count" ref={listRef} tabIndex={-1}>
            {merged.items.length ? `${merged.items.length} new since your last check` :
              fallback || quiet ? "No new roles in the data Timley has" : "Nothing new since your last check"}
          </h2>
          {!merged.items.length && !incomplete.length && <p className="inbox-help">
            {fallback ? "This may change when the feed refreshes." : "You’re caught up. Check again later or widen a saved search."}
          </p>}
          {(merged.counts.tracked + merged.counts.dismissed + merged.counts.seen) > 0 && <p className="inbox-help">
            Hidden: {[
              merged.counts.tracked && `${merged.counts.tracked} already in My jobs`,
              merged.counts.dismissed && `${merged.counts.dismissed} dismissed`,
              merged.counts.seen && `${merged.counts.seen} reviewed before`,
            ].filter(Boolean).join(", ")}.
          </p>}
          <ul className="inbox-list">
            {merged.items.slice(0, shown).map(item => <li className="pick-card" key={item.job.id}>
              <JobCard job={item.job} returnTo="/inbox" />
              <div className="inbox-why">
                <span>{why(item.queries, item.late)}</span>
                {!trackedNow.has(item.job.id) && <button type="button" className="skip-pick" onClick={() => dismiss(item.job)}
                  aria-label={`Dismiss ${item.job.title} at ${item.job.company}`}><Icon name="close" size={15} /> Dismiss</button>}
              </div>
            </li>)}
          </ul>
          {merged.items.length > shown && <button type="button" className="apply inbox-more" onClick={() => setVisible(shown + PAGE)}>
            Show {Math.min(PAGE, merged.items.length - shown)} more of {merged.items.length - shown}
          </button>}
        </>}
      </>}

      {last && <div className="pick-notice inbox-undo">
        <span>{last.kind === "dismiss" ? "Dismissed." : last.kind === "save" ? "Saved." : "Marked reviewed."}</span>
        <button ref={undoRef} type="button" className="text-link" onClick={undo}>Undo</button>
      </div>}
      <p className="sr-only" role="status" aria-live="polite">{message}</p>
    </div>

    <aside className="pick-side inbox-side" aria-label="Inbox searches">
      <section className="saved-searches">
        <h2>Searches in your inbox</h2>
        <ul>
          {queries.map(query => {
            const result = live.find(entry => entry.query === query);
            const label = searchLabel(query);
            const checkpoint = state.searches[query];
            return <li key={query} className="inbox-search">
              <a href={query ? `/jobs?${query}` : "/jobs"}><Icon name="search" size={16} />{label}</a>
              <small>
                {result ? `${statusText[result.status]}${result.status === "complete" ? ` · ${result.total} found` : ""}` : load.status === "loading" ? "Checking…" : ""}
                {checkpoint ? ` · Reviewed through ${when(checkpoint.through)}` : state.startDays ? ` · Starts with the last ${state.startDays === 1 ? "24 hours" : `${state.startDays} days`}` : ""}
              </small>
              <a className="new-matches" href={`/feed.xml${query ? `?${query}` : ""}`} aria-label={`RSS feed for ${label}`}>RSS</a>
            </li>;
          })}
        </ul>
        <a className="text-link" href="/saved">Manage saved searches</a>
      </section>
      {state.dismissed.length > 0 && <section className="saved-searches">
        <h2>Dismissed ({state.dismissed.length})</h2>
        <button type="button" className="text-link" aria-expanded={showDismissed} onClick={() => setShowDismissed(open => !open)}>
          {showDismissed ? "Hide" : "Show"} dismissed roles
        </button>
        {showDismissed && <ul>
          {[...state.dismissed].reverse().map(entry => <li key={entry.id}>
            <span>{entry.title} · {entry.company}</span>
            <button type="button" onClick={() => restore(entry.id, entry.title)} aria-label={`Restore ${entry.title} at ${entry.company}`}>Restore</button>
          </li>)}
        </ul>}
      </section>}
      {state.startDays && <section className="saved-searches">
        <h2>New searches start with</h2>
        <div className="pick-chips" role="group" aria-label="Starting point for new searches">
          {START_CHOICES.map(days => <button key={days} type="button" aria-pressed={state.startDays === days} onClick={() => setStart(days)}>
            {days === 1 ? "24 hours" : `${days} days`}
          </button>)}
        </div>
      </section>}
      <InboxPrivacy />
    </aside>
  </div>;

  function why(matched: string[], late: boolean) {
    const labels = matched.map(searchLabel);
    return (labels.length > 1 ? `Matches ${labels.length} searches: ` : "Matches ") + labels.join("; ") +
      (late ? ". Found earlier but reached Timley after your last review" : "");
  }
}

function InboxPrivacy() {
  return <p className="inbox-privacy"><Icon name="lock" size={15} /> Your inbox, reviews and dismissals stay in this browser. Passkey sync never includes them.</p>;
}
