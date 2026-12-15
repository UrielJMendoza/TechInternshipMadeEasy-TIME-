"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Icon } from "@/app/components/Icon";
import { readSavedJobs, useSavedJobs } from "@/app/components/saved-store";
import {
  DEFAULT_TIMER_MS,
  PRACTICE_CONTEXTS,
  PRACTICE_HANDOFF_KEY,
  PRACTICE_STORAGE_KEY,
  STAR_SECTIONS,
  analyzeStarAnswer,
  bestDraftForItem,
  buildPracticeQuestions,
  changedStarSections,
  cloneStarDraft,
  createPracticeSession,
  createTimerState,
  cycleQuestion,
  draftsEqual,
  emptyStarDraft,
  formatNotesSheet,
  formatSingleAnswer,
  getTimerSnapshot,
  hasAnyDraftContent,
  parsePracticeSession,
  pauseTimer,
  resetTimer,
  resumeTimer,
  serializePracticeSession,
  setCustomQuestionPrompt,
  setTimerMode,
  startTimer,
  type PracticeBriefSeed,
  type PracticeContext,
  type PracticeSession,
  type PracticeTimer,
  type StarDraft,
  type StarSectionKey,
  type TimerMode,
} from "@/lib/interview-practice";

type ViewMode = "setup" | "draft" | "review" | "revise" | "summary";

export type PracticeRoomProps = {
  initialSeed?: PracticeBriefSeed;
  initialQuestionIndex?: number;
  skipSetup?: boolean;
  embedded?: boolean;
  jobLink?: string;
  onBack?: () => void;
  backLabel?: string;
};

const subscribeHydration = () => () => {};

function readStoredSession(): { session: PracticeSession | null; blocked: boolean } {
  try {
    const raw = window.localStorage.getItem(PRACTICE_STORAGE_KEY);
    return { session: parsePracticeSession(raw), blocked: false };
  } catch {
    return { session: null, blocked: true };
  }
}

function consumePersonalJobHandoff(): string {
  try {
    const raw = window.sessionStorage.getItem(PRACTICE_HANDOFF_KEY);
    if (!raw) return "";
    window.sessionStorage.removeItem(PRACTICE_HANDOFF_KEY);
    const parsed = JSON.parse(raw) as { personalJobId?: unknown };
    if (typeof parsed?.personalJobId !== "string" || !/^local_[a-f0-9-]{36}$/.test(parsed.personalJobId)) {
      return "";
    }
    const found = readSavedJobs().find((job) => job.id === parsed.personalJobId);
    return found ? `${found.title} at ${found.company}` : "";
  } catch {
    return "";
  }
}

export function PracticeRoom(props: PracticeRoomProps) {
  const hydrated = useSyncExternalStore(subscribeHydration, () => true, () => false);
  if (!hydrated) {
    return (
      <div className="practice-room">
        <p>Enable JavaScript to practice interview answers in your browser.</p>
      </div>
    );
  }
  return <PracticeWorkspace {...props} />;
}

function PracticeWorkspace({
  initialSeed,
  initialQuestionIndex = 0,
  skipSetup = false,
  embedded = false,
  jobLink = "",
  onBack,
  backLabel = "Back to application brief",
}: PracticeRoomProps) {
  const savedJobs = useSavedJobs();

  const [init] = useState(() => {
    const stored = readStoredSession();
    const handoffRole = !embedded && !initialSeed?.role ? consumePersonalJobHandoff() : "";
    const resolvedRole = (initialSeed?.role || handoffRole || "").trim();
    const hasExplicitSeed = Boolean(
      skipSetup ||
      resolvedRole ||
      initialSeed?.example ||
      initialSeed?.matchedSkills?.length ||
      initialSeed?.missingSkills?.length,
    );

    if (!hasExplicitSeed && stored.session) {
      return {
        session: stored.session,
        view: "draft" as ViewMode,
        rememberOnDevice: true,
        remembered: true,
        hasDeferredSaved: false,
        storageBlocked: stored.blocked,
      };
    }

    const seed: PracticeBriefSeed = {
      ...initialSeed,
      role: resolvedRole,
    };
    const fresh = createPracticeSession(seed);
    fresh.activeIndex = Math.max(0, Math.min(fresh.items.length - 1, initialQuestionIndex));

    return {
      session: fresh,
      view: (skipSetup ? "draft" : "setup") as ViewMode,
      rememberOnDevice: false,
      remembered: Boolean(stored.session),
      hasDeferredSaved: Boolean(stored.session),
      storageBlocked: stored.blocked,
    };
  });

  const [session, setSession] = useState<PracticeSession>(init.session);
  const [view, setView] = useState<ViewMode>(init.view);
  const [timer, setTimer] = useState<PracticeTimer>(() => createTimerState("timed", DEFAULT_TIMER_MS));
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [rememberOnDevice, setRememberOnDevice] = useState<boolean>(init.rememberOnDevice);
  const [remembered, setRemembered] = useState<boolean>(init.remembered);
  const [hasDeferredSaved, setHasDeferredSaved] = useState<boolean>(init.hasDeferredSaved);
  const [storageBlocked, setStorageBlocked] = useState<boolean>(init.storageBlocked);

  const [setupRole, setSetupRole] = useState<string>(init.session.role);
  const [setupExample, setSetupExample] = useState<string>(init.session.example);
  const [setupContext, setSetupContext] = useState<PracticeContext>(init.session.context);
  const [setupTimerMode, setSetupTimerMode] = useState<TimerMode>("timed");
  const [selectedSavedJobId, setSelectedSavedJobId] = useState<string>("");

  const [editingCustomQuestion, setEditingCustomQuestion] = useState<boolean>(false);
  const [customQuestionInput, setCustomQuestionInput] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [timerNotice, setTimerNotice] = useState<string>("");
  const [showCopyFallback, setShowCopyFallback] = useState<boolean>(false);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstTextareaRef = useRef<HTMLTextAreaElement>(null);
  const notesPreviewRef = useRef<HTMLTextAreaElement>(null);
  const matchedSkills = initialSeed?.matchedSkills ?? [];
  const missingSkills = initialSeed?.missingSkills ?? [];
  const briefExamples = (initialSeed?.examples ?? []).map((item) => item.trim()).filter(Boolean);

  function focusHeading() {
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  function persistIfOptedIn(nextSession: PracticeSession, optedIn = rememberOnDevice) {
    if (!optedIn) return true;
    try {
      window.localStorage.setItem(PRACTICE_STORAGE_KEY, serializePracticeSession(nextSession));
      setRemembered(true);
      setHasDeferredSaved(false);
      setStorageBlocked(false);
      return true;
    } catch {
      setStorageBlocked(true);
      setRememberOnDevice(false);
      setStatusMessage("Storage is blocked in this browser. Your drafts stay in memory for this tab — copy or download your notes before leaving.");
      return false;
    }
  }

  function commitSession(updater: (prev: PracticeSession) => PracticeSession) {
    setSession((prev) => {
      const next = updater(prev);
      persistIfOptedIn(next);
      return next;
    });
  }

  // Keep elapsed-time timer accurate even across background tab switches.
  useEffect(() => {
    if (timer.startedAtMs === null) return;

    const syncClock = () => {
      const now = Date.now();
      setNowMs(now);
      const snapshot = getTimerSnapshot(timer, now);
      if (snapshot.timedOut) {
        setTimer((current) => ({ ...current, elapsedMs: current.durationMs, startedAtMs: null }));
        setTimerNotice("Time’s up — your draft is still here. Keep editing, review it, or reset the timer.");
      }
    };

    const interval = window.setInterval(syncClock, 250);
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncClock();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", syncClock);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", syncClock);
    };
  }, [timer]);

  const activeItem = session.items[session.activeIndex] ?? session.items[0];
  const timerSnapshot = getTimerSnapshot(timer, nowMs);
  const progressPercent = timer.mode === "timed"
    ? Math.min(100, Math.round((timerSnapshot.elapsedMs / timer.durationMs) * 100))
    : 0;

  // --- Setup actions ---
  function handlePickSavedJob(jobId: string) {
    setSelectedSavedJobId(jobId);
    const found = savedJobs.find((job) => job.id === jobId);
    if (found) {
      setSetupRole(`${found.title} at ${found.company}`);
    }
  }

  function handleStartFromSetup(event: FormEvent) {
    event.preventDefault();
    const fresh = createPracticeSession({
      role: setupRole,
      example: setupExample,
      context: setupContext,
      matchedSkills,
      missingSkills,
    });
    setSession(fresh);
    persistIfOptedIn(fresh);
    setTimer(createTimerState(setupTimerMode, DEFAULT_TIMER_MS));
    setTimerNotice("");
    setStatusMessage("");
    setEditingCustomQuestion(false);
    setView("draft");
    focusHeading();
  }

  function handleLoadSavedDrafts() {
    const stored = readStoredSession();
    if (!stored.session) {
      setHasDeferredSaved(false);
      setRemembered(false);
      setStatusMessage("No saved drafts found in this browser.");
      return;
    }
    setSession(stored.session);
    setSetupRole(stored.session.role);
    setSetupExample(stored.session.example);
    setSetupContext(stored.session.context);
    setRememberOnDevice(true);
    setRemembered(true);
    setHasDeferredSaved(false);
    setTimer(createTimerState("timed", DEFAULT_TIMER_MS));
    setStatusMessage("Loaded your saved drafts from this browser.");
    setView("draft");
    focusHeading();
  }

  // --- Question navigation & customization ---
  function goToQuestion(index: number) {
    const clamped = Math.max(0, Math.min(session.items.length - 1, index));
    setTimer((current) => resetTimer(pauseTimer(current, Date.now())));
    setTimerNotice("");
    setEditingCustomQuestion(false);
    setStatusMessage("");
    commitSession((prev) => ({ ...prev, activeIndex: clamped }));
    const targetItem = session.items[clamped];
    if (targetItem && (targetItem.firstDraft || targetItem.revisedDraft) && view === "summary") {
      setView("review");
    } else {
      setView("draft");
    }
    focusHeading();
  }

  function handleChangeQuestion() {
    setEditingCustomQuestion(false);
    commitSession((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) =>
        idx === prev.activeIndex
          ? { ...item, question: cycleQuestion(item.question, matchedSkills, missingSkills) }
          : item,
      ),
    }));
    setStatusMessage("Switched to another question. Your current draft was kept.");
  }

  function handleSaveCustomQuestion(event: FormEvent) {
    event.preventDefault();
    if (!customQuestionInput.trim()) return;
    commitSession((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) =>
        idx === prev.activeIndex
          ? { ...item, question: setCustomQuestionPrompt(item.question, customQuestionInput) }
          : item,
      ),
    }));
    setEditingCustomQuestion(false);
    setStatusMessage("Updated the question.");
  }

  function handleSwitchBriefExample(nextExample: string) {
    commitSession((prev) => {
      const rebuilt = buildPracticeQuestions({
        role: prev.role,
        example: nextExample,
        context: prev.context,
        matchedSkills,
        missingSkills,
      });
      return {
        ...prev,
        example: nextExample,
        items: prev.items.map((item, idx) =>
          idx === 1 && !item.question.isCustom ? { ...item, question: rebuilt[1] } : item,
        ),
      };
    });
    setSetupExample(nextExample);
    setStatusMessage("Updated your chosen example.");
  }

  function handleSkipQuestion() {
    const nextIndex = session.activeIndex + 1;
    setTimer((current) => resetTimer(pauseTimer(current, Date.now())));
    setTimerNotice("");
    setEditingCustomQuestion(false);
    commitSession((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) =>
        idx === prev.activeIndex ? { ...item, skipped: true } : item,
      ),
      activeIndex: nextIndex < prev.items.length ? nextIndex : prev.activeIndex,
    }));
    if (nextIndex < session.items.length) {
      setStatusMessage(`Skipped Question ${session.activeIndex + 1}. Moving to Question ${nextIndex + 1}.`);
      setView("draft");
    } else {
      setStatusMessage(`Skipped Question ${session.activeIndex + 1}. Review your notes below.`);
      setView("summary");
    }
    focusHeading();
  }

  // --- Draft editing ---
  function updateStarField(key: StarSectionKey, value: string) {
    const bounded = value.slice(0, 2000);
    commitSession((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) =>
        idx === prev.activeIndex
          ? { ...item, skipped: false, currentDraft: { ...item.currentDraft, [key]: bounded } }
          : item,
      ),
    }));
    if (statusMessage) setStatusMessage("");
  }

  function clearCurrentDraft() {
    commitSession((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) =>
        idx === prev.activeIndex ? { ...item, currentDraft: emptyStarDraft() } : item,
      ),
    }));
    setStatusMessage("Cleared the text boxes for this question.");
  }

  // --- Timer controls ---
  function handleTimerStart() {
    const now = Date.now();
    setNowMs(now);
    setTimer((current) => startTimer(current, now));
    setTimerNotice("90-second timer started.");
  }

  function handleTimerPause() {
    setTimer((current) => pauseTimer(current, Date.now()));
    setTimerNotice("Timer paused.");
  }

  function handleTimerResume() {
    const now = Date.now();
    setNowMs(now);
    setTimer((current) => resumeTimer(current, now));
    setTimerNotice("Timer resumed.");
  }

  function handleTimerReset() {
    setTimer((current) => resetTimer(current));
    setTimerNotice("Timer reset to 1:30. Your draft was kept.");
  }

  function handleTimerModeSwitch(mode: TimerMode) {
    setTimer((current) => setTimerMode(current, mode, Date.now()));
    setTimerNotice(mode === "untimed" ? "Switched to untimed mode. Your draft was kept." : "Switched to the 90-second timer.");
  }

  // --- Review & Revise transitions ---
  function handleSubmitDraftForReview() {
    if (!hasAnyDraftContent(activeItem.currentDraft)) {
      setStatusMessage("Write a sentence or two in any STAR box first, or skip this question.");
      requestAnimationFrame(() => firstTextareaRef.current?.focus());
      return;
    }
    setTimer((current) => pauseTimer(current, Date.now()));
    setTimerNotice("");
    commitSession((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) => {
        if (idx !== prev.activeIndex) return item;
        const snapshot = cloneStarDraft(item.currentDraft);
        if (!item.firstDraft) {
          return { ...item, firstDraft: snapshot, skipped: false };
        }
        return { ...item, revisedDraft: snapshot, skipped: false };
      }),
    }));
    setStatusMessage("");
    setView("review");
    focusHeading();
  }

  function handleStartRetry() {
    setTimer((current) => resetTimer(current));
    setTimerNotice("");
    commitSession((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) => {
        if (idx !== prev.activeIndex) return item;
        const seedDraft = item.revisedDraft ?? item.firstDraft ?? item.currentDraft;
        return { ...item, currentDraft: cloneStarDraft(seedDraft) };
      }),
    }));
    setStatusMessage("");
    setView("revise");
    focusHeading();
  }

  function handleSubmitRevision() {
    if (!hasAnyDraftContent(activeItem.currentDraft)) {
      setStatusMessage("Add your revised answer before comparing versions.");
      requestAnimationFrame(() => firstTextareaRef.current?.focus());
      return;
    }
    setTimer((current) => pauseTimer(current, Date.now()));
    setTimerNotice("");
    commitSession((prev) => ({
      ...prev,
      items: prev.items.map((item, idx) => {
        if (idx !== prev.activeIndex) return item;
        const snapshot = cloneStarDraft(item.currentDraft);
        return {
          ...item,
          firstDraft: item.firstDraft ?? snapshot,
          revisedDraft: snapshot,
          skipped: false,
        };
      }),
    }));
    setStatusMessage("");
    setView("review");
    focusHeading();
  }

  function handleAdvanceAfterReview() {
    const nextIndex = session.activeIndex + 1;
    if (nextIndex < session.items.length) {
      goToQuestion(nextIndex);
    } else {
      setView("summary");
      focusHeading();
    }
  }

  // --- Copy & Download ---
  const notesSheet = formatNotesSheet(session);

  async function copyText(text: string, label: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setShowCopyFallback(false);
      setStatusMessage(`Copied ${label} to clipboard.`);
    } catch {
      setShowCopyFallback(true);
      setStatusMessage("Copy unavailable in this browser. Select the text below or download the notes file.");
      requestAnimationFrame(() => {
        notesPreviewRef.current?.focus();
        notesPreviewRef.current?.select();
      });
    }
  }

  function downloadNotes() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([notesSheet], { type: "text/plain;charset=utf-8" }));
    link.download = "timley-interview-notes.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30_000);
    setStatusMessage("Download started (timley-interview-notes.txt).");
  }

  // --- Persistence, Clear, Delete ---
  function handleToggleRemember(checked: boolean) {
    if (!checked) {
      setRememberOnDevice(false);
      setStatusMessage("Stopped updating saved drafts on this device. Use “Delete saved drafts” to remove the stored copy.");
      return;
    }
    setRememberOnDevice(true);
    const saved = persistIfOptedIn(session, true);
    if (saved) {
      setStatusMessage("Drafts are now remembered on this device. Only use this on a personal computer or phone.");
    }
  }

  function handleClearSession() {
    const cleared: PracticeSession = {
      ...session,
      activeIndex: 0,
      items: session.items.map((item) => ({
        ...item,
        currentDraft: emptyStarDraft(),
        firstDraft: null,
        revisedDraft: null,
        skipped: false,
      })),
    };
    setSession(cleared);
    persistIfOptedIn(cleared);
    setTimer(createTimerState(timer.mode, DEFAULT_TIMER_MS));
    setTimerNotice("");
    setShowCopyFallback(false);
    setStatusMessage("Cleared drafts for this session.");
    setView("draft");
    focusHeading();
  }

  function handleDeleteSavedDrafts() {
    try {
      window.localStorage.removeItem(PRACTICE_STORAGE_KEY);
      setRemembered(false);
      setRememberOnDevice(false);
      setHasDeferredSaved(false);
      setStorageBlocked(false);
      setStatusMessage("Deleted saved drafts from this browser.");
    } catch {
      setStorageBlocked(true);
      setStatusMessage("Could not delete saved data. Check your browser storage settings.");
    }
  }

  // --- Shared sub-renderers ---
  const reviewedDraft = activeItem.revisedDraft ?? activeItem.firstDraft ?? activeItem.currentDraft;
  const feedback = analyzeStarAnswer(reviewedDraft, { focusSkill: activeItem.question.focusSkill });
  const hasRevision = Boolean(activeItem.firstDraft && activeItem.revisedDraft);
  const changedSections = hasRevision
    ? new Set(changedStarSections(activeItem.firstDraft!, activeItem.revisedDraft!))
    : new Set<StarSectionKey>();
  const revisionMatchesFirst = hasRevision && draftsEqual(activeItem.firstDraft, activeItem.revisedDraft);
  const answeredCount = session.items.filter((item) => bestDraftForItem(item) !== null).length;

  function renderTimerBar() {
    return (
      <section className="practice-timer" aria-label="Practice timer">
        <div className="practice-timer-top">
          <div className="practice-timer-mode" role="group" aria-label="Timer mode">
            <button
              type="button"
              aria-pressed={timer.mode === "timed"}
              onClick={() => handleTimerModeSwitch("timed")}
            >
              90s timer
            </button>
            <button
              type="button"
              aria-pressed={timer.mode === "untimed"}
              onClick={() => handleTimerModeSwitch("untimed")}
            >
              Untimed
            </button>
          </div>
          {timer.mode === "timed" ? (
            <div className="practice-timer-readout">
              <span
                className={`practice-clock${timerSnapshot.timedOut ? " is-timeout" : ""}`}
                aria-label={`Time remaining ${timerSnapshot.display}`}
              >
                <Icon name="clock" size={18} />
                {timerSnapshot.display}
              </span>
              {timerSnapshot.status === "idle" && (
                <button type="button" className="practice-timer-btn" onClick={handleTimerStart}>
                  <Icon name="play" size={16} /> Start timer
                </button>
              )}
              {timerSnapshot.status === "running" && (
                <button type="button" className="practice-timer-btn" onClick={handleTimerPause}>
                  <Icon name="pause" size={16} /> Pause
                </button>
              )}
              {timerSnapshot.status === "paused" && (
                <button type="button" className="practice-timer-btn" onClick={handleTimerResume}>
                  <Icon name="play" size={16} /> Resume
                </button>
              )}
              {(timerSnapshot.status === "running" || timerSnapshot.status === "paused" || timerSnapshot.status === "timed_out") && (
                <button type="button" className="practice-timer-btn" onClick={handleTimerReset}>
                  <Icon name="refresh" size={16} /> Reset
                </button>
              )}
            </div>
          ) : (
            <span className="practice-field-hint">Untimed — take as long as you need. No camera or mic needed.</span>
          )}
        </div>
        {timer.mode === "timed" && (
          <div className="practice-timer-bar" aria-hidden="true">
            <div
              className={`practice-timer-fill${timerSnapshot.timedOut ? " is-timeout" : ""}`}
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}
        {timerSnapshot.timedOut && (
          <p className="practice-timeout-note">
            Time’s up — your draft is still here. Keep editing, review it, or reset the timer.
          </p>
        )}
        <p className="sr-only" role="status" aria-live="polite">{timerNotice}</p>
      </section>
    );
  }

  function renderStarInputs(highlightTarget?: StarSectionKey | "overall") {
    return (
      <div className="practice-star-grid">
        {STAR_SECTIONS.map((section, idx) => {
          const fieldId = `star-${section.key}`;
          const isTarget = highlightTarget === section.key;
          return (
            <div
              key={section.key}
              className={`practice-star-field${isTarget ? " is-target" : ""}`}
            >
              <label className="practice-field" htmlFor={fieldId}>
                <span className="practice-star-header">
                  <span>{section.label}</span>
                  {isTarget && <span className="practice-diff-badge">Focus here</span>}
                </span>
                <span className="practice-field-hint">{section.hint}</span>
              </label>
              <textarea
                id={fieldId}
                ref={idx === 0 ? firstTextareaRef : undefined}
                rows={section.key === "action" ? 3 : 2}
                maxLength={2000}
                value={activeItem.currentDraft[section.key]}
                placeholder={section.placeholder}
                onChange={(event) => updateStarField(section.key, event.target.value)}
              />
            </div>
          );
        })}
      </div>
    );
  }

  function renderVersionCard(title: string, draft: StarDraft, isRevised: boolean) {
    return (
      <section className={`practice-version-card${isRevised ? " is-revised" : ""}`} aria-label={title}>
        <h3>{title}</h3>
        <dl className="practice-version-list">
          {STAR_SECTIONS.map(({ key, label }) => {
            const value = draft[key].trim();
            const isChanged = isRevised && changedSections.has(key);
            const wasEmpty = isRevised && !(activeItem.firstDraft?.[key].trim());
            return (
              <div key={key} className="practice-version-item">
                <dt>
                  <span>{label}</span>
                  {isChanged && (
                    <span className="practice-diff-badge">{wasEmpty ? "Added" : "Updated"}</span>
                  )}
                </dt>
                <dd className={value ? undefined : "is-empty"}>
                  {value || "Not drafted yet"}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
    );
  }

  function renderPrivacyFooter() {
    return (
      <footer className="practice-privacy" aria-label="Draft privacy and device storage">
        <p className="practice-privacy-note">
          <Icon name="lock" size={16} />
          <span>
            Text-only practice — no microphone or camera permission. Drafts stay in memory in this tab unless you choose to remember them on this device. Nothing is sent to Timley or analytics.
          </span>
        </p>
        <div className="practice-bar">
          <div>
            <label className="practice-choice">
              <input
                type="checkbox"
                checked={rememberOnDevice}
                onChange={(event) => handleToggleRemember(event.target.checked)}
              />
              Remember drafts on this device
            </label>
            {storageBlocked && (
              <p className="practice-field-hint">
                Browser storage appears blocked. Drafts still work in memory — copy or download your notes before closing this tab.
              </p>
            )}
          </div>
          <div className="practice-bar-start practice-bar">
            {view !== "setup" && (
              <button type="button" className="text-link" onClick={handleClearSession}>
                Clear session
              </button>
            )}
            {remembered && (
              <button type="button" className="text-link text-link-danger" onClick={handleDeleteSavedDrafts}>
                <Icon name="trash" size={16} /> Delete saved drafts
              </button>
            )}
          </div>
        </div>
      </footer>
    );
  }

  return (
    <div className={`practice-room${embedded ? " practice-room-embedded" : ""}`}>
      {hasDeferredSaved && (
        <div className="practice-banner" role="region" aria-label="Earlier saved drafts">
          <p>You have saved practice drafts stored in this browser from an earlier session.</p>
          <div className="practice-banner-actions">
            <button type="button" className="text-link" onClick={handleLoadSavedDrafts}>
              Load saved drafts
            </button>
            <button type="button" className="text-link text-link-danger" onClick={handleDeleteSavedDrafts}>
              Delete saved drafts
            </button>
          </div>
        </div>
      )}

      {view === "setup" ? (
        <form className="practice-setup" onSubmit={handleStartFromSetup} autoComplete="off">
          <div className="practice-bar">
            <h2 tabIndex={-1} ref={headingRef}>Set up a 10-minute practice round</h2>
            {onBack && (
              <button type="button" className="text-link" onClick={onBack}>
                ← {backLabel}
              </button>
            )}
          </div>
          <p>
            You’ll practice three questions, one at a time — a skill story, a concrete project, and a trade-off or learning gap. No formal work experience needed.
          </p>

          {savedJobs.length > 0 && (
            <label className="practice-field" htmlFor="practice-saved-job">
              Start from a role in My jobs <small>(optional)</small>
              <select
                id="practice-saved-job"
                value={selectedSavedJobId}
                onChange={(event) => handlePickSavedJob(event.target.value)}
              >
                <option value="">Choose a saved role or type your own below</option>
                {savedJobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} at {job.company}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="practice-field" htmlFor="practice-role">
            Role and company <small>(optional)</small>
            <input
              id="practice-role"
              type="text"
              maxLength={340}
              value={setupRole}
              placeholder="e.g. Software Engineering Intern at North Lake Systems"
              onChange={(event) => setSetupRole(event.target.value)}
            />
          </label>

          <fieldset className="practice-fieldset">
            <legend>Where are your examples coming from? <small>(great for a blank start)</small></legend>
            <div className="practice-chips">
              {PRACTICE_CONTEXTS.map((ctx) => (
                <button
                  key={ctx.id}
                  type="button"
                  className="practice-chip"
                  aria-pressed={setupContext === ctx.id}
                  onClick={() => setSetupContext(setupContext === ctx.id ? "general" : ctx.id)}
                >
                  {ctx.label}
                </button>
              ))}
            </div>
            <p className="practice-field-hint">
              {PRACTICE_CONTEXTS.find((ctx) => ctx.id === setupContext)?.hint
                ?? "Pick one to tailor the three prompts for career fairs, classes, volunteering, or personal projects."}
            </p>
          </fieldset>

          <label className="practice-field" htmlFor="practice-example">
            One project, class, or club example to practice <small>(optional)</small>
            <textarea
              id="practice-example"
              rows={2}
              maxLength={1000}
              value={setupExample}
              placeholder="e.g. Built a Python script in my sophomore lab to clean survey results for 120 students."
              onChange={(event) => setSetupExample(event.target.value)}
            />
          </label>

          <fieldset className="practice-fieldset">
            <legend>Pacing</legend>
            <div className="practice-chips">
              <button
                type="button"
                className="practice-chip"
                aria-pressed={setupTimerMode === "timed"}
                onClick={() => setSetupTimerMode("timed")}
              >
                <Icon name="clock" size={16} /> 90-second timer
              </button>
              <button
                type="button"
                className="practice-chip"
                aria-pressed={setupTimerMode === "untimed"}
                onClick={() => setSetupTimerMode("untimed")}
              >
                Untimed practice
              </button>
            </div>
          </fieldset>

          <div className="practice-bar">
            <button type="submit" className="apply">
              Start practicing <Icon name="arrow" />
            </button>
            {jobLink && (
              <a className="text-link" href={jobLink}>
                View job listing
              </a>
            )}
          </div>
        </form>
      ) : (
        <>
          <div className="practice-role-strip">
            <div className="practice-role-name">
              <span className="practice-plane-mark" aria-hidden="true" />
              <strong>
                {session.role || (
                  PRACTICE_CONTEXTS.find((ctx) => ctx.id === session.context)?.label
                    ? `${PRACTICE_CONTEXTS.find((ctx) => ctx.id === session.context)!.label} practice`
                    : "Interview practice room"
                )}
              </strong>
            </div>
            <div className="practice-bar-start practice-bar">
              {onBack ? (
                <button type="button" className="text-link" onClick={onBack}>
                  ← {backLabel}
                </button>
              ) : (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setTimer((current) => pauseTimer(current, Date.now()));
                    setSetupRole(session.role);
                    setSetupExample(session.example);
                    setSetupContext(session.context);
                    setSetupTimerMode(timer.mode);
                    setView("setup");
                    focusHeading();
                  }}
                >
                  Change setup
                </button>
              )}
              {view !== "summary" && (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => {
                    setTimer((current) => pauseTimer(current, Date.now()));
                    setView("summary");
                    focusHeading();
                  }}
                >
                  Notes ({answeredCount}/3)
                </button>
              )}
            </div>
          </div>

          <nav className="practice-steps" aria-label="Practice questions">
            {session.items.map((item, idx) => {
              const state = item.revisedDraft
                ? "revised"
                : item.firstDraft
                  ? "drafted"
                  : item.skipped
                    ? "skipped"
                    : "open";
              const statusText = state === "revised"
                ? "Revised"
                : state === "drafted"
                  ? "Drafted"
                  : state === "skipped"
                    ? "Skipped"
                    : "Ready";
              const shortTitle = item.question.slot === "shared-skill"
                ? "Skill story"
                : item.question.slot === "concrete-project"
                  ? "Concrete project"
                  : "Trade-off or gap";
              return (
                <button
                  key={item.question.id}
                  type="button"
                  className="practice-step"
                  data-state={state}
                  aria-current={view !== "summary" && idx === session.activeIndex ? "step" : undefined}
                  onClick={() => goToQuestion(idx)}
                >
                  <span className="practice-step-num">Question {idx + 1}</span>
                  <span className="practice-step-title">{shortTitle}</span>
                  <span className="practice-step-status">{statusText}</span>
                </button>
              );
            })}
          </nav>

          {view === "draft" && (
            <>
              <section className="practice-question-box" aria-label="Current interview question">
                <span className="practice-slot-tag">
                  Question {session.activeIndex + 1} of 3 · {activeItem.question.slotLabel}
                </span>
                <h2 tabIndex={-1} ref={headingRef}>{activeItem.question.prompt}</h2>
                <div className="practice-question-controls">
                  <button type="button" className="text-link" onClick={handleChangeQuestion}>
                    <Icon name="refresh" size={16} /> Try another question
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      setCustomQuestionInput(activeItem.question.prompt);
                      setEditingCustomQuestion((open) => !open);
                    }}
                  >
                    <Icon name="edit" size={16} /> {editingCustomQuestion ? "Close custom prompt" : "Write my own question"}
                  </button>
                </div>
                {editingCustomQuestion && (
                  <form className="practice-custom-form" onSubmit={handleSaveCustomQuestion}>
                    <label className="practice-field" htmlFor="custom-question-input">
                      Your question
                      <input
                        id="custom-question-input"
                        type="text"
                        maxLength={320}
                        value={customQuestionInput}
                        onChange={(event) => setCustomQuestionInput(event.target.value)}
                        required
                      />
                    </label>
                    <div className="practice-bar practice-bar-start">
                      <button type="submit" className="practice-timer-btn">Use this question</button>
                      <button type="button" className="text-link" onClick={() => setEditingCustomQuestion(false)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
                {(session.example || briefExamples.length > 0) && (
                  <div className="practice-example-box">
                    <strong>Chosen example for reference</strong>
                    {briefExamples.length > 1 ? (
                      <label className="practice-field" htmlFor="brief-example-picker">
                        <span className="sr-only">Choose an example from your application brief</span>
                        <select
                          id="brief-example-picker"
                          value={session.example}
                          onChange={(event) => handleSwitchBriefExample(event.target.value)}
                        >
                          {briefExamples.map((example, idx) => (
                            <option key={idx} value={example}>
                              {example.slice(0, 120)}{example.length > 120 ? "…" : ""}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                    {session.example && <p>{session.example}</p>}
                  </div>
                )}
              </section>

              {renderTimerBar()}
              {renderStarInputs()}

              <div className="practice-bar">
                <button type="button" className="apply" onClick={handleSubmitDraftForReview}>
                  Review answer <Icon name="arrow" />
                </button>
                <div className="practice-bar practice-bar-start">
                  <button type="button" className="text-link" onClick={handleSkipQuestion}>
                    Skip question
                  </button>
                  <button
                    type="button"
                    className="text-link"
                    disabled={!hasAnyDraftContent(activeItem.currentDraft)}
                    onClick={clearCurrentDraft}
                  >
                    Clear draft
                  </button>
                </div>
              </div>
            </>
          )}

          {view === "review" && (
            <>
              <div className="practice-bar">
                <h2 tabIndex={-1} ref={headingRef}>
                  {hasRevision ? `Compare your versions · Question ${session.activeIndex + 1}` : `Review your answer · Question ${session.activeIndex + 1}`}
                </h2>
              </div>
              <p>{activeItem.question.prompt}</p>

              <div className="practice-star-pills" role="list" aria-label="STAR outline check">
                {feedback.sections.map((section) => (
                  <div
                    key={section.key}
                    role="listitem"
                    className={`practice-star-pill ${section.present ? "is-present" : "is-missing"}`}
                  >
                    <strong>{section.label}</strong>
                    <span>{section.present ? "Drafted" : "Missing"}</span>
                  </div>
                ))}
              </div>

              <section className="practice-suggestion" aria-labelledby="practice-suggestion-title">
                <span className="practice-suggestion-eyebrow">One specific improvement</span>
                <h3 id="practice-suggestion-title">{feedback.suggestion.headline}</h3>
                <p>{feedback.suggestion.detail}</p>
                <p className="practice-suggestion-reason">Why: {feedback.suggestion.reason}</p>
              </section>

              {hasRevision ? (
                <>
                  {revisionMatchesFirst && (
                    <p className="practice-field-hint">
                      Your revised text currently matches your first draft. Try updating the suggested section above to see the difference side by side.
                    </p>
                  )}
                  <div className="practice-compare" aria-label="First and revised versions">
                    {renderVersionCard("First version", activeItem.firstDraft!, false)}
                    {renderVersionCard("Revised version", activeItem.revisedDraft!, true)}
                  </div>
                </>
              ) : (
                renderVersionCard("Your first draft", activeItem.firstDraft ?? activeItem.currentDraft, false)
              )}

              {showCopyFallback && (
                <div className="practice-sheet-preview">
                  <label className="practice-field" htmlFor="practice-answer-fallback">
                    Select and copy this answer
                    <textarea
                      id="practice-answer-fallback"
                      ref={notesPreviewRef}
                      readOnly
                      rows={6}
                      value={formatSingleAnswer(activeItem.question.prompt, reviewedDraft)}
                    />
                  </label>
                </div>
              )}

              <div className="practice-bar">
                {!hasRevision ? (
                  <>
                    <button type="button" className="apply" onClick={handleStartRetry}>
                      Try again <Icon name="arrow" />
                    </button>
                    <div className="practice-bar practice-bar-start">
                      <button type="button" className="text-link" onClick={handleAdvanceAfterReview}>
                        {session.activeIndex < session.items.length - 1 ? "Next question" : "View interview notes"}
                      </button>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => copyText(formatSingleAnswer(activeItem.question.prompt, reviewedDraft), "this answer")}
                      >
                        <Icon name="copy" size={16} /> Copy answer
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <button type="button" className="apply" onClick={handleAdvanceAfterReview}>
                      {session.activeIndex < session.items.length - 1 ? "Next question" : "View interview notes"} <Icon name="arrow" />
                    </button>
                    <div className="practice-bar practice-bar-start">
                      <button type="button" className="text-link" onClick={handleStartRetry}>
                        Revise again
                      </button>
                      <button
                        type="button"
                        className="text-link"
                        onClick={() => copyText(formatSingleAnswer(activeItem.question.prompt, reviewedDraft), "this answer")}
                      >
                        <Icon name="copy" size={16} /> Copy answer
                      </button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}

          {view === "revise" && (
            <>
              <h2 tabIndex={-1} ref={headingRef}>
                Try again · Question {session.activeIndex + 1} of 3
              </h2>
              <p>{activeItem.question.prompt}</p>

              <section className="practice-suggestion" aria-labelledby="revise-tip-title">
                <span className="practice-suggestion-eyebrow">Focus for this retry</span>
                <h3 id="revise-tip-title">{feedback.suggestion.headline}</h3>
                <p>{feedback.suggestion.detail}</p>
              </section>

              {activeItem.firstDraft && (
                <details className="practice-peek">
                  <summary>Peek at your first draft</summary>
                  <dl className="practice-version-list">
                    {STAR_SECTIONS.map(({ key, label }) => (
                      <div key={key} className="practice-version-item">
                        <dt>{label}</dt>
                        <dd className={activeItem.firstDraft![key].trim() ? undefined : "is-empty"}>
                          {activeItem.firstDraft![key].trim() || "Not drafted"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}

              {renderTimerBar()}
              {renderStarInputs(feedback.suggestion.targetSection)}

              <div className="practice-bar">
                <button type="button" className="apply" onClick={handleSubmitRevision}>
                  Compare versions <Icon name="arrow" />
                </button>
                <div className="practice-bar practice-bar-start">
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => {
                      setTimer((current) => pauseTimer(current, Date.now()));
                      setView("review");
                      focusHeading();
                    }}
                  >
                    Back to review
                  </button>
                  <button type="button" className="text-link" onClick={clearCurrentDraft}>
                    Clear draft
                  </button>
                </div>
              </div>
            </>
          )}

          {view === "summary" && (
            <>
              <div className="practice-bar">
                <h2 tabIndex={-1} ref={headingRef}>Your interview notes</h2>
                <span className="practice-slot-tag">
                  {answeredCount} of 3 questions drafted
                </span>
              </div>
              <p>
                Reuse this concise question-and-answer sheet before your call or career fair. Where you revised an answer, your latest version is included.
              </p>

              <div className="practice-summary-cards">
                {session.items.map((item, idx) => {
                  const best = bestDraftForItem(item);
                  return (
                    <section key={item.question.id} className="practice-summary-card">
                      <div className="practice-bar">
                        <h3>{idx + 1}. {item.question.prompt}</h3>
                        <button type="button" className="text-link" onClick={() => goToQuestion(idx)}>
                          {best ? "Edit or retry" : "Practice this"}
                        </button>
                      </div>
                      {best ? (
                        <dl className="practice-version-list">
                          {STAR_SECTIONS.map(({ key, label }) => {
                            const val = best[key].trim();
                            if (!val) return null;
                            return (
                              <div key={key} className="practice-version-item">
                                <dt>{label}</dt>
                                <dd>{val}</dd>
                              </div>
                            );
                          })}
                        </dl>
                      ) : (
                        <p>{item.skipped ? "Skipped during this round." : "No notes drafted yet."}</p>
                      )}
                    </section>
                  );
                })}
              </div>

              <div className="practice-sheet-preview">
                <label className="practice-field" htmlFor="practice-notes-sheet">
                  Question-and-answer sheet
                  <span className="practice-field-hint">
                    {showCopyFallback
                      ? "Select all text in this box (Ctrl/Cmd+A, then Ctrl/Cmd+C) or use Download notes below."
                      : "Plain text you can paste into your notes app or download before class."}
                  </span>
                </label>
                <textarea
                  id="practice-notes-sheet"
                  ref={notesPreviewRef}
                  readOnly
                  rows={10}
                  value={notesSheet}
                />
              </div>

              <div className="practice-bar">
                <button type="button" className="apply" onClick={downloadNotes}>
                  <Icon name="download" /> Download notes (.txt)
                </button>
                <div className="practice-bar practice-bar-start">
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => copyText(notesSheet, "all interview notes")}
                  >
                    <Icon name="copy" size={16} /> Copy all notes
                  </button>
                  <button type="button" className="text-link" onClick={() => goToQuestion(0)}>
                    Back to questions
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}

      <p className="practice-status" role="status" aria-live="polite">{statusMessage}</p>
      {renderPrivacyFooter()}
    </div>
  );
}
