"use client";

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Feedback } from "./Feedback";
import { Icon } from "@/app/components/Icon";
import { PracticeRoom } from "@/app/practice/PracticeRoom";
import { bulletTip, compareResume, prepQuestions } from "@/lib/resume-match";

const sample = {
  role: "Data analyst intern at North Lake",
  description: "Analyze customer survey data with SQL and Python. Present findings in Tableau. Familiarity with Excel and A/B testing is a plus.",
  resume: "Campus dining research project\nBuilt a Python dashboard to compare wait times across 4 dining halls for 650 students.\nAnalyzed survey responses with SQL and Excel.\nPresented recommendations to the student council.",
};
const key = "timley:resume-match:v1";
const subscribe = () => () => {};

type Inputs = { role: string; description: string; link: string };
function savedResume() {
  try { return localStorage.getItem(key)?.slice(0, 30000) ?? ""; }
  catch { return ""; }
}

export function Match(props: Inputs) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  return ready ? <Editor {...props} /> : <p>Enable JavaScript to compare text in your browser.</p>;
}

function Editor({ role: title, description: original, link }: Inputs) {
  const [role, setRole] = useState(title);
  const [resume, setResume] = useState(savedResume);
  const [remembered, setRemembered] = useState(!!savedResume());
  const [posting, setPosting] = useState(original);
  const [extra, setExtra] = useState("");
  const [message, setMessage] = useState("");
  const [keep, setKeep] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [demo, setDemo] = useState(false);
  const [report, setReport] = useState<ReturnType<typeof compareResume> | null>(null);
  const [edits, setEdits] = useState<string[]>([]);
  const [draft, setDraft] = useState<{ original: string[]; revised: string[] } | null>(null);
  const [notes, setNotes] = useState("");
  const [practicing, setPracticing] = useState<{ questionIndex: number; exampleIndex: number } | null>(null);
  const results = useRef<HTMLHeadingElement>(null);
  const firstInput = useRef<HTMLInputElement>(null);

  function reset() {
    setReport(null);
    setPracticing(null);
    setRole(title);
    setPosting(original);
    setResume(savedResume());
    setExtra("");
    setNotes("");
    setDraft(null);
    setMessage("");
    setKeep(false);
    setDemo(false);
  }

  function analyze(event: FormEvent) {
    event.preventDefault();
    if (!posting.trim() || !resume.trim()) return setMessage("Paste both the job description and your résumé.");
    const result = compareResume(posting, resume, extra);
    setReport(result);
    setDownloaded(false);
    const originals = result.highlights.map(item => item.text);
    const next = originals.map(text => {
      const index = draft?.original.indexOf(text) ?? -1;
      return draft && index >= 0 ? draft.revised[index] : text;
    });
    if (draft) next.push(...draft.revised.slice(draft.original.length).filter(line => line.trim()));
    setEdits(next.length ? next : [""]);
    setMessage("");
    if (keep && !demo) {
      try { localStorage.setItem(key, resume); setRemembered(true); }
      catch { setMessage("Storage is blocked. You can still download this brief."); }
    }
    requestAnimationFrame(() => results.current?.focus());
  }

  function forget() {
    try {
      localStorage.removeItem(key);
      setRemembered(false);
      setKeep(false);
      setResume("");
      setDraft(null);
      setEdits([]);
      setNotes("");
      setMessage("Removed the saved résumé from this browser.");
    } catch { setMessage("Could not clear this browser’s data. Please check your browser settings."); }
  }

  function edit() {
    if (report) setDraft({ original: report.highlights.map(item => item.text), revised: edits });
    setReport(null);
    setMessage("");
    requestAnimationFrame(() => firstInput.current?.focus());
  }

  if (!report) return <form className="match-editor" onSubmit={analyze} autoComplete="off">
    <div className="match-bar">
      <p><Icon name="lock" size={17} /> Both texts stay in your browser.</p>
      {demo ? <button className="text-link" type="button" onClick={reset}>Exit example</button> :
        !draft && !resume && !posting && !role ? <button type="button" className="text-link" onClick={() => {
          setDemo(true); setResume(sample.resume); setPosting(sample.description); setRole(sample.role); setKeep(false);
        }}>Try an example</button> : null}
    </div>
    {draft && <p>We’ll keep your notes and edits to examples that still match.</p>}
    {link && <p className="match-source"><a href={link} target="_blank" rel="noopener noreferrer">Open listing ↗</a>
      {original ? " Check the text below against the full posting." : " Paste the full description from the employer’s page."}</p>}
    <label>Role and company <small>(optional)</small>
      <input ref={firstInput} placeholder="e.g. Operations intern at North Lake" maxLength={340} value={role} onChange={e => setRole(e.target.value)} />
    </label>
    <div className="match-columns">
      <label>Job description
        <textarea value={posting} onChange={e => setPosting(e.target.value)} maxLength={30000} rows={9} placeholder="Paste the responsibilities and qualifications from the posting." required spellCheck={false} />
      </label>
      <label>Your résumé
        <textarea value={resume} onChange={e => setResume(e.target.value)} maxLength={30000} rows={9} placeholder="Paste your experience, projects and skills. Leave out your contact details." required spellCheck={false} />
      </label>
    </div>
    <label>Extra skills to look for <small>(optional, up to 12)</small>
      <input value={extra} onChange={e => setExtra(e.target.value)} maxLength={400} placeholder="Separate terms with commas, e.g. public health, grant writing" />
    </label>
    <div className="match-bar">
      <div>
        {!demo && <label className="match-choice"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} />
          {remembered ? "Update my saved résumé" : "Remember my résumé in this browser"}</label>}
        {keep && <small>Only save on a personal device. Anyone using this browser can read it.</small>}
        {remembered && <button className="text-link" type="button" onClick={forget}>Forget saved résumé</button>}
      </div>
      <button className="apply" type="submit">Compare skills <Icon name="arrow" /></button>
    </div>
    {message && <p role="status">{message}</p>}
  </form>;

  const questions = prepQuestions(report);
  const hits = report.matched.map(m => m.name).join(", ");
  const gaps = report.missing.map(m => m.name).join(", ");
  const brief = [role || "Application prep", hits && "Skills in both texts\n" + hits,
    gaps && "Check before applying\n" + gaps,
    edits.some(e => e.trim()) && "My examples\n" + edits.filter(e => e.trim()).map(e => "• " + e.trim()).join("\n"),
    "Interview practice\n" + questions.map((q, i) => (i + 1) + ". " + q).join("\n"),
    notes.trim() && "My notes\n" + notes.trim()].filter(Boolean).join("\n\n");

  async function copy(text: string) {
    try { await navigator.clipboard.writeText(text); setMessage("Copied to clipboard."); }
    catch { setMessage("Copy unavailable. Select your text or download the brief."); }
  }
  function download() {
    const file = document.createElement("a");
    file.href = URL.createObjectURL(new Blob([brief], { type: "text/plain;charset=utf-8" }));
    file.download = "timley-application-brief.txt";
    file.click();
    setTimeout(() => URL.revokeObjectURL(file.href), 30000);
    setMessage("Download started.");
    setDownloaded(true);
  }
  const nonEmptyExamples = edits.map(e => e.trim()).filter(Boolean);
  function openPractice(questionIndex = 0, exampleIndex = 0) {
    setPracticing({ questionIndex, exampleIndex });
  }
  if (practicing) {
    const chosenExample = edits[practicing.exampleIndex]?.trim() || nonEmptyExamples[0] || "";
    return <PracticeRoom
      embedded
      skipSetup
      initialQuestionIndex={practicing.questionIndex}
      initialSeed={{
        role: role.trim(),
        example: chosenExample,
        examples: nonEmptyExamples,
        matchedSkills: report.matched.map(m => m.name),
        missingSkills: report.missing.map(m => m.name),
      }}
      jobLink={link}
      onBack={() => {
        setPracticing(null);
        requestAnimationFrame(() => results.current?.focus());
      }}
    />;
  }
  const total = report.matched.length + report.missing.length;
  return <div className="match-results">
    <div className="match-bar">
      <h2 tabIndex={-1} ref={results}>{demo ? "Example · " : ""}{role || "Your application brief"}</h2>
      <button type="button" className="text-link" onClick={edit}>Edit inputs</button>
    </div>
    <div className="match-tally">
      <strong>{total ? report.matched.length + " of " + total + " skills mentioned in both texts" : "No recognized skills in this posting"}</strong>
      <p>{total ? "Open any skill to check the exact wording. A missing term may be optional." : "Edit your inputs to add specific skills from this posting, separated by commas."}</p>
    </div>
    <div className="match-columns">
      {[report.matched, report.missing].map((skills, i) => <section key={i} className={i ? "missing" : "matched"}>
        <h3>{i ? "Check the posting" : "In your résumé"} ({skills.length})</h3>
        {skills.length ? skills.map(skill => <details key={skill.name}>
          <summary>{skill.name}</summary>
          <p><strong>Job</strong> {skill.posting}</p>
          {skill.evidence ? <p><strong>Résumé</strong> {skill.evidence}</p> : <p>Only include this if you have a real example.</p>}
        </details>) : <p>{i ? "No other recognized terms to check." : "No matching terms found."}</p>}
      </section>)}
    </div>
    <h2>Refine your examples</h2>
    <p>Use these edits in your résumé. Download your brief before editing inputs or leaving.</p>
    {edits.map((line, i) => <div className="match-bullet" key={i}>
      <label>{report.highlights[i]?.labels.join(" · ") || "Your project or experience"}
        <textarea id={"example-" + i} rows={3} maxLength={1000} value={line} onChange={e => {
          setEdits(edits.map((item, j) => i === j ? e.target.value : item)); setMessage("");
        }} />
      </label>
      <div className="match-bar">
        <p>{bulletTip(line)}</p>
        <div className="match-bar">
          <button type="button" className="text-link" disabled={!line.trim()} onClick={() => openPractice(1, i)}>Practice with this example</button>
          <button type="button" className="text-link" disabled={!line.trim()} onClick={() => copy(line)}>Copy bullet</button>
        </div>
      </div>
    </div>)}
    {edits.length < 5 && <div><button type="button" className="text-link" onClick={() => {
      setEdits([...edits, ""]);
      requestAnimationFrame(() => document.getElementById("example-" + edits.length)?.focus());
    }}>+ Add my own example</button></div>}
    <div className="match-practice-row">
      <h2>Practice for the interview</h2>
      <button type="button" className="text-link" onClick={() => openPractice(0)}>
        <Icon name="plane" size={16} /> Practice these questions <Icon name="arrow" size={16} />
      </button>
    </div>
    <ol className="match-question-list">{questions.map((q, i) => <li key={q}>
      <div className="match-question-item">
        <span>{q}</span>
        <button type="button" className="text-link" onClick={() => openPractice(i)}>Practice</button>
      </div>
    </li>)}</ol>
    <label>My notes<textarea rows={4} value={notes} maxLength={4000} onChange={e => { setNotes(e.target.value); setMessage(""); }} placeholder="What was the challenge, what did you do, and what changed?" /></label>
    <div className="match-bar match-actions">
      <button className="apply" type="button" onClick={download}><Icon name="download" /> Download brief</button>
      <button type="button" className="text-link" onClick={() => copy(brief)}>Copy brief</button>
      <button type="button" className="text-link" onClick={reset}>{demo ? "Use my résumé" : "Start over"}</button>
    </div>
    {link && <a className="text-link" href={link} target="_blank" rel="noopener noreferrer">Return to the job listing ↗</a>}
    <p aria-live="polite">{message}</p>
    {downloaded && !demo && <Feedback />}
  </div>;
}
