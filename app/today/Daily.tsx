"use client";

import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { useSavedJobs } from "@/app/components/saved-store";
import { FollowUps } from "@/app/components/SavedWorkflow";
import { JobCard } from "@/app/components/JobCard";
import { Icon } from "@/app/components/Icon";
import { SaveSearch } from "@/app/components/SavedSearches";
import type { JobCardData } from "@/app/components/job-types";
import { fields, preferences, type Preferences } from "@/supabase/functions/matches/preferences";
import { matchQuery, dailyPicks } from "@/lib/daily-picks";
import { localDay } from "@/lib/follow-up";
import { account, authenticate } from "./account";

const initial: Preferences = { field: "all", role: "internship", remote: false, location: "", keyword: "" };
const storage = "timley:daily:v1";
const skippedKey = "timley:skipped:v1";
const subscribe = () => () => {};

function readLocal() {
  try { return preferences(JSON.parse(localStorage.getItem(storage) ?? "null")); }
  catch { return null; }
}

type Skipped = { day: string; ids: string[] };
function readSkipped(): Skipped {
  const day = localDay(new Date());
  try {
    const data = JSON.parse(localStorage.getItem(skippedKey) ?? "null");
    if (data?.day === day && Array.isArray(data.ids)) {
      return { day, ids: data.ids.filter((id: unknown) => typeof id === "string").slice(-250) };
    }
  } catch { /* Browsing still works without storage. */ }
  return { day, ids: [] };
}

export function Daily() {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  return ready ? <Workspace /> : <p className="picks-loading">Loading preferences… <a href="/jobs">Browse all jobs</a></p>;
}

function Workspace() {
  const [active, setActive] = useState(readLocal);
  const [draft, setDraft] = useState(active ?? initial);
  const [editing, setEditing] = useState(!active);
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState("");
  const [filterNotice, setFilterNotice] = useState("");
  const jobs = useSavedJobs();
  const [skipped, setSkipped] = useState(readSkipped);

  useEffect(() => {
    let live = true;
    account("read").then(data => {
      const current = preferences(data.preferences);
      if (!live || !current) return;
      setSigned(true);
      setActive(current);
      setDraft(current);
      setEditing(false);
    }).catch(() => {
      if (live) setNotice("Couldn’t check sign-in. You can still browse on this device.");
    }).finally(() => { if (live) setBusy(false); });
    const timer = setInterval(() => {
      const day = localDay(new Date());
      setSkipped(prev => prev.day === day ? prev : readSkipped());
    }, 60000);
    return () => { live = false; clearInterval(timer); };
  }, []);

  async function update(action: "register" | "login" | "logout" | "delete" | "save") {
    if (busy) return;
    setBusy(true);
    setNotice("");
    setFilterNotice("");
    try {
      if (action === "logout" || action === "delete") {
        await account(action);
        setConfirm(false);
        setSigned(false);
        const local = readLocal();
        setActive(local);
        setDraft(local ?? initial);
        setEditing(!local);
        setNotice(action === "delete" ? "Account deleted. Remove the passkey in your password manager." : "Signed out. Your browser’s own saves stay here.");
        return;
      }
      let next = preferences(draft)!;
      if (action !== "save") {
        next = await authenticate(action, editing ? next : active ?? next);
        setSigned(true);
        setNotice(action === "register" ? "Passkey created. Your preferences are synced." : "Signed in. Your preferences are ready.");
      } else if (signed) {
        await account("save", next);
        setNotice("Search preferences synced.");
      } else {
        try { localStorage.setItem(storage, JSON.stringify(next)); }
        catch { setFilterNotice("Your browser blocked storage. Picks are available for this visit."); }
      }
      setActive(next);
      setDraft(next);
      setEditing(false);
    } catch (error) {
      const show = action === "save" ? setFilterNotice : setNotice;
      show(error instanceof DOMException ? "Sign-in didn’t finish. Try again or continue without signing in." :
        error instanceof Error ? error.message : "Please try again.");
    } finally { setBusy(false); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void update("save");
  }

  function skip(ids: string[]) {
    const next = { day: localDay(new Date()), ids: ids.slice(-250) };
    setSkipped(next);
    try { localStorage.setItem(skippedKey, JSON.stringify(next)); }
    catch { setFilterNotice("Skips will last for this visit only."); }
  }

  const query = active ? matchQuery(active) : "";
  const [batch, setBatch] = useState(0);
  return <div className="pick-layout">
    <a className="account-shortcut" href="#sign-in"><Icon name="lock" size={15} />{signed ? "Passkey settings" : "Sign in or create a passkey"} <Icon name="arrow" size={16} /></a>
    <div className="pick-main">
      {filterNotice && <p role="status" className="pick-notice">{filterNotice}</p>}
      {editing ? <form className="pick-form" onSubmit={submit}>
        <h2>What are you looking for?</h2>
        <fieldset disabled={busy}>
          <legend>Role</legend>
          <div className="pick-chips">
            {(["internship", "new-grad", "all"] as const).map((role, index) =>
              <button key={role} type="button" aria-pressed={draft.role === role} onClick={() => setDraft({ ...draft, role })}>
                {["Internships", "New grad", "Both"][index]}
              </button>)}
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend>Field</legend>
          <div className="pick-chips">
            {(Object.keys(fields) as Preferences["field"][]).map(field =>
              <button key={field} type="button" aria-pressed={draft.field === field} onClick={() => setDraft({ ...draft, field })}>{fields[field]}</button>)}
          </div>
        </fieldset>
        <div className="pick-inputs">
          <label>Keyword <span>(optional)</span><input type="search" placeholder="e.g. Product design" value={draft.keyword} maxLength={80} onChange={e => setDraft({ ...draft, keyword: e.target.value })} disabled={busy} /></label>
          <label>Location <span>(optional)</span><input placeholder="City or state" value={draft.location} maxLength={80} onChange={e => setDraft({ ...draft, location: e.target.value })} disabled={busy} /></label>
        </div>
        <label className="pick-check"><input type="checkbox" checked={draft.remote} onChange={e => setDraft({ ...draft, remote: e.target.checked })} disabled={busy} /> Remote only</label>
        <div className="pick-row"><button className="apply" disabled={busy}>Show my picks <Icon name="arrow" /></button>
          {active && <button className="text-link" type="button" disabled={busy} onClick={() => { setDraft(active); setEditing(false); }}>Cancel</button>}
        </div>
        <p>{signed ? "Changes sync to your passkey account." : "Filters stay in this browser. No sign-in needed."}</p>
      </form> : active && <>
        <div className="pick-row pick-summary">
          <h2>{[fields[active.field], active.role === "internship" ? "Internships" : active.role === "new-grad" ? "New grad" : "Both levels", active.keyword, active.location, active.remote ? "Remote" : ""].filter(Boolean).join(" · ")}</h2>
          <button className="text-link" type="button" disabled={busy} onClick={() => setEditing(true)}><Icon name="edit" size={16} /> Edit filters</button>
        </div>
        <div className="pick-row pick-inbox">
          <p>Want only what’s new since your last visit? Save these filters, then open your inbox.</p>
          <SaveSearch query={query} />
          <a className="text-link" href="/inbox"><Icon name="bell" size={16} /> Open inbox</a>
        </div>
        <Batch key={query + skipped.day + batch} query={query} excluded={jobs.flatMap(j => [j.id, ...(j.legacyIds ?? [])])}
          skipped={skipped.ids} onSkip={skip} next={() => setBatch(n => n + 1)} />
      </>}

    </div>
    <aside className="pick-side" aria-label="Daily tools">
      <section className="pick-account" id="sign-in">
        <Icon name="lock" size={23} />
        {notice && <p role="status" className="pick-notice">{notice}</p>}
        <h2>{signed ? "Signed in" : "Take your filters with you"}</h2>
        <p>{signed ? "Your filters sync when you open this page." : "Use a passkey to sync your filters across devices. Sign in with your PIN, face or fingerprint."} Jobs, skips, notes and autofill stay in this browser.</p>
        {signed ? confirm ? <>
          <p>Delete your synced filters and sign out on all devices?</p>
          <button type="button" disabled={busy} onClick={() => update("delete")}>Yes, delete account</button>
          <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
        </> : <>
          <button type="button" disabled={busy} onClick={() => update("logout")}>Sign out</button>
          <button type="button" disabled={busy} onClick={() => setConfirm(true)}>Delete account</button>
        </> : <>
          <button type="button" disabled={busy} onClick={() => update("login")}>Sign in with a passkey</button>
          <button type="button" disabled={busy} onClick={() => update("register")}>Create a passkey</button>
        </>}
      </section>
      <a className="pick-shortcut" href="/inbox"><Icon name="bell" /> New since last check <Icon name="arrow" /></a>
      <a className="pick-shortcut" href="/saved"><Icon name="bookmark" /> My jobs ({jobs.length}) <Icon name="arrow" /></a>
      <FollowUps compact />
      <a className="pick-shortcut" href="/resume-match"><Icon name="check" /> Résumé match <Icon name="arrow" /></a>
      <a className="pick-shortcut" href="/practice"><Icon name="plane" /> Interview practice <Icon name="arrow" /></a>
      <a className="pick-shortcut" href="/autofill"><Icon name="sparkle" /> Application autofill <Icon name="arrow" /></a>
    </aside>
  </div>;
}

function Batch({ query, excluded, skipped, onSkip, next }: {
  query: string; excluded: string[]; skipped: string[]; onSkip: (ids: string[]) => void; next: () => void;
}) {
  const [cards, setCards] = useState<JobCardData[] | null>(null);
  const [failure, setFailure] = useState(false);
  const [initialExcluded] = useState(() => new Set([...excluded, ...skipped]));
  useEffect(() => {
    const controller = new AbortController();
    let live = true;
    const timeout = setTimeout(() => controller.abort(), 15000);
    async function fetchPicks() {
      const items: JobCardData[] = [];
      let cursor = "";
      for (let i = 0; i < 4; i++) {
        const params = new URLSearchParams(query);
        if (cursor) params.set("cursor", cursor);
        const res = await fetch("/api/jobs?" + params, { signal: controller.signal });
        if (!res.ok) throw new Error();
        const page = await res.json();
        items.push(...page.items);
        cursor = page.nextCursor;
        if (!cursor || dailyPicks(items, initialExcluded).length === 5) break;
      }
      if (live) setCards(dailyPicks(items, initialExcluded));
    }
    void fetchPicks().catch(() => { if (live) setFailure(true); }).finally(() => clearTimeout(timeout));
    return () => { live = false; clearTimeout(timeout); controller.abort(); };
  }, [query, initialExcluded]);

  const all = "/jobs" + (query ? "?" + query : "");
  if (failure) return <p className="pick-empty" role="alert">Couldn’t load picks. <button type="button" className="text-link" onClick={next}>Try again</button> or <a href={all}>see all matches</a>.</p>;
  if (!cards) return <p className="pick-empty" role="status">Finding your next five…</p>;
  const hidden = new Set(skipped);
  const saved = new Set(excluded);
  const visible = cards.filter(job => !hidden.has(job.id));
  const reviewed = cards.length - visible.filter(job => !saved.has(job.id)).length;
  const done = reviewed === cards.length;
  return <section aria-label="Your picks" className="pick-batch">
    {!!cards.length && <div className="pick-progress">
      <progress max={cards.length} value={reviewed} /><span role="status">{reviewed} of {cards.length} reviewed</span>
    </div>}
    {!!skipped.length && <div className="pick-row skipped"><span>Skipped today ({skipped.length})</span>
      <button type="button" className="text-link" onClick={() => { onSkip(skipped.slice(0, -1)); if (!cards.some(c => c.id === skipped.at(-1))) next(); }}>Undo last skip</button>
      <button type="button" className="text-link" onClick={() => { onSkip([]); next(); }}>Reset skips</button></div>}
    {!cards.length && <p className="pick-empty">No more picks in the latest results. Try a different field or a wider location.</p>}
    {visible.map(job => <div className="pick-card" key={job.id}>
      <JobCard job={job} returnTo="/today" />
      {!saved.has(job.id) && <button type="button" className="skip-pick" onClick={() => onSkip([...skipped, job.id])}>
        <Icon name="close" size={15} /> Skip today</button>}
    </div>)}
    {done && !!cards.length && <div className="pick-empty" role="status">
      <h2>You’re all caught up.</h2><p>Your saved roles are in My jobs. Come back tomorrow or keep exploring.</p>
      <button className="apply" type="button" onClick={next}>Show more picks <Icon name="arrow" /></button>
    </div>}
    <div className="pick-row pick-links"><a href={all}>All matching jobs <Icon name="arrow" /></a>
      <a href={"/alerts?search=1&" + query}><Icon name="bell" /> Get alerts</a></div>
  </section>;
}
