"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { fromResume } from "@/lib/resume-import";
import { Icon } from "@/app/components/Icon";
import { groups, PROFILE_KEY, parseProfile } from "@/extension/profile.js";

const subscribe = () => () => {};
const client = () => true;
const server = () => false;
type Values = Record<string, string>;

function readProfile(): Values | null {
  try {
    return parseProfile(localStorage.getItem(PROFILE_KEY));
  } catch {
    return null;
  }
}

export function Profile() {
  // Only mount the editor once client-side handlers are ready. No private
  // field ever has an HTML name or participates in a network submission.
  const ready = useSyncExternalStore(subscribe, client, server);
  return ready ? <Editor /> : <p>Enable JavaScript to edit your profile in this browser.</p>;
}

function Editor() {
  const [saved, setSaved] = useState(readProfile);
  const [draft, setDraft] = useState<Values>(saved ?? {});
  const [message, setMessage] = useState(saved ? "" : "Storage is unavailable. You can still copy individual fields.");
  const [confirm, setConfirm] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [resume, setResume] = useState("");
  const [copied, setCopied] = useState("");
  const dirty = Object.keys({ ...draft, ...saved }).some(key => (saved?.[key] ?? "") !== (draft[key] ?? ""));
  const count = Object.values(draft).filter(value => value.trim()).length;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = parseProfile(JSON.stringify(draft));
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
      setDraft(next);
      setSaved(next);
      setConfirm(false);
      setMessage("Profile saved in this browser. Keep a Timley tab open while applying.");
    } catch {
      setMessage("Couldn’t save. Allow browser storage or copy individual fields.");
    }
  }

  function clear() {
    try {
      localStorage.removeItem(PROFILE_KEY);
      setSaved({});
      setDraft({});
      setCopied("");
      setResume("");
      setPasting(false);
      setMessage("Profile cleared from this browser.");
    } catch {
      setMessage("Couldn’t clear the profile. Check your browser’s site data settings.");
    }
    setConfirm(false);
  }

  async function copy(key: string, label: string) {
    try {
      await navigator.clipboard.writeText(draft[key].trim());
      setCopied(key);
      setMessage(label + " copied.");
    } catch {
      const input = document.getElementById("profile-" + key) as HTMLInputElement;
      input.select();
      setMessage("Use your device’s Copy command on the selected text.");
    }
  }

  return (
    <form className="profile-editor" onSubmit={save}>
      <div className="profile-heading">
        <h2>My profile</h2>
        <span>{count} of {groups.flatMap(group => group.fields).length} filled</span>
      </div>
      <p>All fields are optional. Your profile stays in this browser. Use a personal device.</p>
      <div className="resume-import">
        {!pasting ? <button className="text-link" type="button" onClick={() => { setPasting(true); setConfirm(false); }}>
          <Icon name="sparkle" /> Paste résumé to fill blanks
        </button> : <>
          <label htmlFor="resume">Paste your résumé text</label>
          <p>Read locally and discarded after use. Check the suggested details before saving.</p>
          <textarea id="resume" spellCheck={false} autoComplete="off" rows={5} maxLength={30000}
            value={resume} onChange={event => setResume(event.target.value)} />
          <div className="pick-row">
            <button className="apply" type="button" disabled={!resume.trim()} onClick={() => {
              const additions = fromResume(resume, draft);
              const added = Object.keys(additions).length;
              setDraft({ ...draft, ...additions });
              setResume("");
              setPasting(false);
              setConfirm(false);
              setMessage(added ? "Added " + added + (added === 1 ? " detail." : " details.") + " Review before saving." : "No new details found. You can fill the remaining fields below.");
            }}>Fill empty fields</button>
            <button type="button" className="text-link" onClick={() => { setResume(""); setPasting(false); }}>Cancel</button>
          </div>
        </>}
      </div>
      {groups.map(group => (
        <fieldset key={group.title}>
          <legend>{group.title}</legend>
          <div className="profile-fields">
            {group.fields.map(([key, label, hint]) => (
              <div key={key}>
                <label htmlFor={"profile-" + key}>{label}</label>
                <div className="profile-input">
                  <input id={"profile-" + key} value={draft[key] ?? ""} autoComplete={hint}
                    type={["email", "tel", "url"].includes(hint) ? hint : "text"}
                    placeholder={hint === "url" ? "https://" : undefined}
                    inputMode={key === "year" ? "numeric" : undefined}
                    pattern={key === "year" ? "[0-9]{4}" : undefined}
                    title={key === "year" ? "Enter a four-digit year" : undefined}
                    maxLength={key === "year" ? 4 : 300}
                    onChange={event => {
                      setDraft({ ...draft, [key]: event.target.value });
                      setCopied("");
                      setConfirm(false);
                      setMessage("");
                    }} />
                  {draft[key]?.trim() && (
                    <button type="button" aria-label={"Copy " + label} onClick={() => copy(key, label)}>
                      {copied === key ? "Copied" : "Copy"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="profile-controls">
        {confirm ? (
          <>
            <span>Delete all profile details?</span>
            <button type="button" className="text-link" onClick={clear}>Yes, clear</button>
            <button type="button" className="text-link" onClick={() => setConfirm(false)}>Cancel</button>
          </>
        ) : (
          <>
            <button type="submit" className="apply" disabled={!count || !dirty}>{dirty ? "Save profile" : count ? "Profile saved" : "Save profile"}</button>
            {Boolean(count || Object.keys(saved ?? {}).length) && <button type="button" className="text-link" onClick={() => setConfirm(true)}>Clear profile</button>}
            <a className="text-link" href="/jobs">Find jobs →</a>
          </>
        )}
        <span role="status">{message}</span>
      </div>
    </form>
  );
}
