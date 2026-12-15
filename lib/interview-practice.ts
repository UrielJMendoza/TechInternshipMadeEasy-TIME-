/**
 * Pure domain logic for Timley's browser-only Interview Practice Room.
 *
 * Uses erasable TypeScript only (no enums or parameter properties) so Node's
 * built-in stripTypeScriptTypes can test this production module directly.
 * All drafts stay in memory unless the student opts in to browser storage.
 */

export const DEFAULT_TIMER_MS = 90_000;
export const PRACTICE_STORAGE_KEY = "timley:interview-practice:v1";
export const PRACTICE_HANDOFF_KEY = "timley:practice-handoff:v1";

export type PracticeContext =
  | "general"
  | "career-fair"
  | "class"
  | "volunteering"
  | "personal-project";

export const PRACTICE_CONTEXTS: readonly {
  id: PracticeContext;
  label: string;
  hint: string;
}[] = [
  {
    id: "career-fair",
    label: "Career fair",
    hint: "Quick stories for a 2-minute booth chat or first recruiter screen.",
  },
  {
    id: "class",
    label: "Class project",
    hint: "Coursework, labs, group assignments, or teaching-assistant projects.",
  },
  {
    id: "volunteering",
    label: "Campus or volunteering",
    hint: "Student clubs, tutoring, community events, or campus jobs.",
  },
  {
    id: "personal-project",
    label: "Personal project",
    hint: "Something you built, analyzed, or organized on your own time.",
  },
];

export type QuestionSlot = "shared-skill" | "concrete-project" | "trade-off";

export type PracticeQuestion = {
  id: string;
  slot: QuestionSlot;
  slotLabel: string;
  prompt: string;
  focusSkill?: string;
  alternates: string[];
  alternateIndex: number;
  isCustom?: boolean;
};

export type PracticeBriefSeed = {
  role?: string;
  example?: string;
  examples?: string[];
  matchedSkills?: string[];
  missingSkills?: string[];
  context?: PracticeContext;
};

export type StarSectionKey = "situation" | "task" | "action" | "result";

export const STAR_SECTIONS: readonly {
  key: StarSectionKey;
  label: string;
  hint: string;
  placeholder: string;
}[] = [
  {
    key: "situation",
    label: "Situation",
    hint: "1–2 sentences on the class, club, volunteer role, or project.",
    placeholder: "In my sophomore databases lab, our team of three had to track campus dining wait times…",
  },
  {
    key: "task",
    label: "Task",
    hint: "What problem you needed to solve or what piece you owned.",
    placeholder: "I was responsible for cleaning the survey data and making it readable for student council…",
  },
  {
    key: "action",
    label: "Action",
    hint: "The concrete steps you took yourself — use “I” where you owned the work.",
    placeholder: "I wrote the SQL queries to filter incomplete rows and built a simple chart comparing peak hours…",
  },
  {
    key: "result",
    label: "Result",
    hint: "What changed, what shipped, or what you learned. Stick to real details.",
    placeholder: "Student council used the summary to request an extra shift at lunch, and I learned how to test edge cases first.",
  },
];

export type StarDraft = {
  situation: string;
  task: string;
  action: string;
  result: string;
};

export function emptyStarDraft(): StarDraft {
  return { situation: "", task: "", action: "", result: "" };
}

export function cloneStarDraft(draft: StarDraft): StarDraft {
  return {
    situation: draft.situation,
    task: draft.task,
    action: draft.action,
    result: draft.result,
  };
}

export function hasAnyDraftContent(draft: StarDraft | null | undefined): boolean {
  if (!draft) return false;
  return STAR_SECTIONS.some(({ key }) => draft[key].trim().length > 0);
}

export function starDraftWordCount(draft: StarDraft): number {
  const combined = STAR_SECTIONS.map(({ key }) => draft[key].trim()).filter(Boolean).join(" ");
  if (!combined) return 0;
  return combined.split(/\s+/).length;
}

export function draftsEqual(a: StarDraft | null, b: StarDraft | null): boolean {
  if (!a || !b) return a === b;
  return STAR_SECTIONS.every(({ key }) => a[key].trim() === b[key].trim());
}

export function changedStarSections(first: StarDraft, revised: StarDraft): StarSectionKey[] {
  return STAR_SECTIONS
    .filter(({ key }) => first[key].trim() !== revised[key].trim())
    .map(({ key }) => key);
}

function cleanText(value: string, maxLen = 400): string {
  return value.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function shortSnippet(value: string, maxLen = 110): string {
  const cleaned = cleanText(value, 240);
  if (cleaned.length <= maxLen) return cleaned;
  const slice = cleaned.slice(0, maxLen - 1);
  const boundary = slice.lastIndexOf(" ");
  return (boundary > maxLen * 0.55 ? slice.slice(0, boundary) : slice).replace(/[\s,.;:]+$/, "") + "…";
}

function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const cleaned = cleanText(raw, 300);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

/**
 * Build a focused set of 3 interview questions:
 * 1. Tied to a skill mentioned in both texts (or a core skill for the blank-state path)
 * 2. Tied to a concrete project (reusing the student's chosen example when present)
 * 3. Tied to a trade-off or learning gap (reusing a missing skill when present)
 */
export function buildPracticeQuestions(seed: PracticeBriefSeed = {}): PracticeQuestion[] {
  const context = seed.context ?? "general";
  const matched = uniqueStrings(seed.matchedSkills ?? []);
  const missing = uniqueStrings(seed.missingSkills ?? []);
  const chosenExample = cleanText(seed.example ?? "", 260);
  const roleLabel = cleanText(seed.role ?? "", 160);

  // Slot 1: Shared skill (or core skill for blank-state context)
  const skillAlternates: string[] = [];
  for (const skill of matched.slice(0, 4)) {
    skillAlternates.push(
      `Tell me about a time you used ${skill}. What did you do yourself, and how did you know it worked?`,
    );
  }
  if (context === "career-fair") {
    skillAlternates.push(
      "In about 90 seconds, walk me through one skill you want to use in an internship and a specific example of it.",
      "What is a practical skill you picked up in a class or club that prepares you for this team?",
      "If a recruiter asks what you are strongest at right now, which concrete example backs it up?",
    );
  } else if (context === "class") {
    skillAlternates.push(
      "Tell me about a technical or analytical skill you used in a class assignment. What part did you own?",
      "Walk me through a lab or coursework problem where you had to apply a concept from lecture to something messy.",
      "Describe a skill you practiced in a class project that you would bring to an internship team.",
    );
  } else if (context === "volunteering") {
    skillAlternates.push(
      "Tell me about a skill you relied on while volunteering or helping run a campus group. What did you handle directly?",
      "Describe a time you coordinated with students, faculty, or community members to keep an activity on track.",
      "Walk me through a practical skill you developed outside class that transfers well to a workplace.",
    );
  } else if (context === "personal-project") {
    skillAlternates.push(
      "Tell me about a skill or tool you used on a personal project. What did you build yourself, and how did you test it?",
      "Walk me through a problem you solved on a side project using a skill you are confident discussing.",
      "Describe a time you used a tool you taught yourself to make a personal project more useful.",
    );
  } else {
    skillAlternates.push(
      roleLabel
        ? `Tell me about a skill you would bring to ${roleLabel}. What did you do yourself, and how did you verify the outcome?`
        : "Tell me about a skill you want to highlight for this role. What did you do yourself, and how did you know it worked?",
      "Describe a time you used a tool or method from class, a club, or a project to solve a real problem.",
      "Which hands-on skill are you most comfortable being asked follow-up questions about? Walk through an example.",
    );
  }
  const slot1Alternates = uniqueStrings(skillAlternates);

  // Slot 2: Concrete project
  const projectAlternates: string[] = [];
  if (chosenExample) {
    projectAlternates.push(
      `Walk me through this example from your prep: “${shortSnippet(chosenExample)}” What was your specific role, and what changed because of it?`,
      `If an interviewer asks follow-up questions about “${shortSnippet(chosenExample)}”, what challenge came up and how did you handle it?`,
    );
  }
  if (context === "career-fair") {
    projectAlternates.push(
      "Tell me about one concrete project — from class, a club, or on your own — that you like bringing up at a career fair.",
      "Walk me through a project you finished recently. What was your contribution, and who used or saw the result?",
      "Pick one project on your résumé or in your coursework and explain what made it harder than it looked at first.",
    );
  } else if (context === "class") {
    projectAlternates.push(
      "Tell me about a class project you are proud of. What part did you build or write yourself, and how did you test it?",
      "Describe a group assignment where your piece had to fit together with classmates' work. What did you do to make it succeed?",
      "Walk me through a course project that did not work on the first try and how you got it working.",
    );
  } else if (context === "volunteering") {
    projectAlternates.push(
      "Tell me about a campus event, club initiative, or volunteer project you helped deliver. What did you own from start to finish?",
      "Walk me through a time you spotted something disorganized in a club or volunteer role and improved it.",
      "Describe a concrete project you helped organize for other students or community members and what changed as a result.",
    );
  } else if (context === "personal-project") {
    projectAlternates.push(
      "Walk me through a personal project you built from scratch. Why did you start it, and what did you finish?",
      "Tell me about a concrete feature or piece of a personal project that took real iteration to get right.",
      "Describe how you scoped a personal project so you could finish something usable instead of leaving it half-done.",
    );
  } else {
    projectAlternates.push(
      "Which concrete project — from a class, club, volunteer role, or side project — best prepares you for this role? What changed because of your work?",
      "Walk me through a project you worked on where you had to figure out the next step without step-by-step instructions.",
      "Tell me about a project that ran into an unexpected snag. What did you do yourself to keep it moving?",
    );
  }
  const slot2Alternates = uniqueStrings(projectAlternates);

  // Slot 3: Trade-off or learning gap
  const gapAlternates: string[] = [];
  for (const gap of missing.slice(0, 3)) {
    gapAlternates.push(
      `This role mentions ${gap}, which isn’t in your current résumé text. How would you get up to speed on it, and what related skill have you learned quickly before?`,
    );
  }
  if (context === "career-fair") {
    gapAlternates.push(
      "When a role lists a tool or language you haven’t used yet, how do you talk about your learning process? Share a time you ramped up quickly.",
      "Tell me about a trade-off you made under a tight deadline on a school or personal project, and what you would change with more time.",
      "What is a gap you noticed in your own skills this semester, and what concrete step did you take to close it?",
    );
  } else if (context === "class") {
    gapAlternates.push(
      "Tell me about a trade-off you had to make on a class project before the deadline. Why did you choose that path, and what would you do differently?",
      "Describe a topic or tool in a course that did not click right away. How did you close that learning gap?",
      "Walk me through a mistake or assumption you caught late in an assignment and how you adjusted.",
    );
  } else if (context === "volunteering") {
    gapAlternates.push(
      "Tell me about a trade-off you made when time, budget, or volunteers were limited. How did you decide what to prioritize?",
      "Describe a time you stepped into a club or volunteer responsibility you hadn’t done before. How did you get up to speed?",
      "What is one thing from a past event or group project that you would handle differently next time, and why?",
    );
  } else if (context === "personal-project") {
    gapAlternates.push(
      "What trade-off did you make on a personal project — such as keeping the design simple versus adding features — and what would you do differently now?",
      "Tell me about a technical or design gap you hit mid-project and how you learned enough to unblock yourself.",
      "Describe a decision you made early in a project that you later had to rethink.",
    );
  } else {
    gapAlternates.push(
      "What trade-off did you make on a recent project, and what would you do differently if you rebuilt it?",
      "Tell me about a skill or tool you had to learn from scratch to finish a project. How did you approach that learning gap?",
      "Describe a constraint — time, scope, or unfamiliar tools — that forced you to simplify your plan. What did you decide?",
    );
  }
  const slot3Alternates = uniqueStrings(gapAlternates);

  return [
    {
      id: "q-skill",
      slot: "shared-skill",
      slotLabel: matched[0] ? `Skill in both texts · ${matched[0]}` : "Skill story",
      prompt: slot1Alternates[0],
      ...(matched[0] ? { focusSkill: matched[0] } : {}),
      alternates: slot1Alternates,
      alternateIndex: 0,
    },
    {
      id: "q-project",
      slot: "concrete-project",
      slotLabel: chosenExample ? "Your chosen example" : "Concrete project",
      prompt: slot2Alternates[0],
      alternates: slot2Alternates,
      alternateIndex: 0,
    },
    {
      id: "q-tradeoff",
      slot: "trade-off",
      slotLabel: missing[0] ? `Learning gap · ${missing[0]}` : "Trade-off or learning gap",
      prompt: slot3Alternates[0],
      ...(missing[0] ? { focusSkill: missing[0] } : {}),
      alternates: slot3Alternates,
      alternateIndex: 0,
    },
  ];
}

export function cycleQuestion(question: PracticeQuestion, matchedSkills: readonly string[] = [], missingSkills: readonly string[] = []): PracticeQuestion {
  const total = question.alternates.length;
  if (total <= 1) return question;
  const nextIndex = (question.alternateIndex + 1) % total;
  const nextPrompt = question.alternates[nextIndex];
  let slotLabel = question.slotLabel;
  let focusSkill = question.focusSkill;
  if (question.slot === "shared-skill") {
    const matchedSkill = matchedSkills[nextIndex];
    focusSkill = matchedSkill;
    slotLabel = matchedSkill ? `Skill in both texts · ${matchedSkill}` : "Skill story";
  } else if (question.slot === "trade-off") {
    const gapSkill = missingSkills[nextIndex];
    focusSkill = gapSkill;
    slotLabel = gapSkill ? `Learning gap · ${gapSkill}` : "Trade-off or learning gap";
  }
  return {
    ...question,
    prompt: nextPrompt,
    alternateIndex: nextIndex,
    slotLabel,
    focusSkill,
    isCustom: false,
  };
}

export function setCustomQuestionPrompt(question: PracticeQuestion, rawPrompt: string): PracticeQuestion {
  const prompt = cleanText(rawPrompt, 320);
  if (!prompt) return question;
  return {
    ...question,
    prompt,
    slotLabel: "Custom question",
    focusSkill: undefined,
    isCustom: true,
  };
}

// --- Elapsed-time Timer ---

export type TimerMode = "timed" | "untimed";
export type TimerStatus = "idle" | "running" | "paused" | "timed_out";

export type PracticeTimer = {
  mode: TimerMode;
  durationMs: number;
  elapsedMs: number;
  startedAtMs: number | null;
};

export type TimerSnapshot = {
  mode: TimerMode;
  status: TimerStatus;
  elapsedMs: number;
  remainingMs: number | null;
  timedOut: boolean;
  display: string;
};

export function createTimerState(mode: TimerMode = "timed", durationMs = DEFAULT_TIMER_MS): PracticeTimer {
  return {
    mode,
    durationMs: Math.max(1_000, durationMs),
    elapsedMs: 0,
    startedAtMs: null,
  };
}

export function getElapsedMs(timer: PracticeTimer, nowMs: number): number {
  if (timer.startedAtMs === null) return timer.elapsedMs;
  const delta = Math.max(0, nowMs - timer.startedAtMs);
  return timer.elapsedMs + delta;
}

export function formatDuration(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.ceil(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function formatElapsed(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function getTimerSnapshot(timer: PracticeTimer, nowMs: number): TimerSnapshot {
  const rawElapsed = getElapsedMs(timer, nowMs);
  if (timer.mode === "untimed") {
    return {
      mode: "untimed",
      status: timer.startedAtMs !== null ? "running" : timer.elapsedMs > 0 ? "paused" : "idle",
      elapsedMs: rawElapsed,
      remainingMs: null,
      timedOut: false,
      display: "Untimed",
    };
  }
  const timedOut = rawElapsed >= timer.durationMs;
  const remainingMs = Math.max(0, timer.durationMs - rawElapsed);
  const status: TimerStatus = timedOut
    ? "timed_out"
    : timer.startedAtMs !== null
      ? "running"
      : timer.elapsedMs > 0
        ? "paused"
        : "idle";
  return {
    mode: "timed",
    status,
    elapsedMs: Math.min(rawElapsed, timer.durationMs),
    remainingMs,
    timedOut,
    display: formatDuration(remainingMs),
  };
}

export function startTimer(timer: PracticeTimer, nowMs: number): PracticeTimer {
  if (timer.mode === "untimed") return timer;
  const snapshot = getTimerSnapshot(timer, nowMs);
  if (snapshot.timedOut) {
    return { ...timer, elapsedMs: timer.durationMs, startedAtMs: null };
  }
  if (timer.startedAtMs !== null) return timer;
  return { ...timer, startedAtMs: nowMs };
}

export function pauseTimer(timer: PracticeTimer, nowMs: number): PracticeTimer {
  if (timer.startedAtMs === null) return timer;
  const elapsed = getElapsedMs(timer, nowMs);
  const clamped = timer.mode === "timed" ? Math.min(elapsed, timer.durationMs) : elapsed;
  return { ...timer, elapsedMs: clamped, startedAtMs: null };
}

export function resumeTimer(timer: PracticeTimer, nowMs: number): PracticeTimer {
  return startTimer(timer, nowMs);
}

export function resetTimer(timer: PracticeTimer): PracticeTimer {
  return { ...timer, elapsedMs: 0, startedAtMs: null };
}

export function setTimerMode(timer: PracticeTimer, mode: TimerMode, nowMs: number): PracticeTimer {
  if (timer.mode === mode) return timer;
  if (mode === "untimed") {
    // Switching to untimed pauses cleanly without erasing anything.
    const paused = pauseTimer(timer, nowMs);
    return { ...paused, mode: "untimed", startedAtMs: null };
  }
  return { ...timer, mode: "timed", elapsedMs: 0, startedAtMs: null };
}

// --- STAR Outline Feedback (transparent, non-numeric, zero invented claims) ---

export type StarSectionStatus = {
  key: StarSectionKey;
  label: string;
  present: boolean;
  text: string;
};

export type StarFeedback = {
  sections: StarSectionStatus[];
  missing: StarSectionKey[];
  wordCount: number;
  suggestion: {
    targetSection: StarSectionKey | "overall";
    headline: string;
    detail: string;
    reason: string;
  };
};

const firstPerson = /\b(i|my|myself|i'd|i've|i'm)\b/i;
const teamOnly = /\b(we|our|us|team)\b/i;

function wordList(text: string): string[] {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/) : [];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mentionsSkill(text: string, skill: string): boolean {
  const escaped = escapeRegExp(skill.trim());
  if (!escaped) return false;
  return new RegExp(`(?:^|[^\\p{L}\\p{N}_+#])${escaped}(?:$|[^\\p{L}\\p{N}_+#])`, "iu").test(text);
}

/**
 * Inspect the four STAR sections and return exactly one transparent, actionable
 * suggestion based on missing or under-specified sections. Never returns a
 * numeric hiring score, generic praise, or invented accomplishments.
 */
export function analyzeStarAnswer(draft: StarDraft, options: { focusSkill?: string } = {}): StarFeedback {
  const sections: StarSectionStatus[] = STAR_SECTIONS.map(({ key, label }) => {
    const text = draft[key].trim();
    return { key, label, present: text.length > 0, text };
  });
  const missing = sections.filter((section) => !section.present).map((section) => section.key);
  const wordCount = starDraftWordCount(draft);

  // 1. Completely blank draft
  if (missing.length === STAR_SECTIONS.length) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "situation",
        headline: "Start with one sentence in Situation",
        detail: "Name the class, club, volunteer role, or personal project so you have a concrete story to build on.",
        reason: "All four STAR sections are empty.",
      },
    };
  }

  // 2. Prioritize the most impactful missing section: Action -> Result -> Situation -> Task
  if (missing.includes("action")) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "action",
        headline: "Add your Action",
        detail: "Write one or two concrete steps you took yourself, using “I” so your contribution is clear.",
        reason: "The Action section is blank.",
      },
    };
  }

  if (missing.includes("result")) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "result",
        headline: "Add a Result",
        detail: "Note what worked, who used it, what finished on time, or what you learned — stick to real outcomes only.",
        reason: "The Result section is blank.",
      },
    };
  }

  if (missing.includes("situation")) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "situation",
        headline: "Add a brief Situation",
        detail: "Give one or two sentences of context (which class, club, or project) before jumping into what you did.",
        reason: "The Situation section is blank.",
      },
    };
  }

  if (missing.includes("task")) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "task",
        headline: "Clarify your Task",
        detail: "State the specific problem you needed to solve or which part of the project you owned.",
        reason: "The Task section is blank.",
      },
    };
  }

  // 3. All four sections are present — inspect transparent structural checks
  const actionText = draft.action.trim();
  const resultText = draft.result.trim();
  const actionWords = wordList(actionText).length;
  const resultWords = wordList(resultText).length;
  const combined = sections.map((s) => s.text).join(" ");

  if (teamOnly.test(actionText) && !firstPerson.test(actionText)) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "action",
        headline: "Separate your own steps from the group’s",
        detail: "Replace one “we” in Action with the exact step you handled yourself.",
        reason: "Action mentions group work without using “I” or “my”.",
      },
    };
  }

  if (actionWords < 6) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "action",
        headline: "Make your Action more specific",
        detail: "Add one concrete tool, choice, or step you took so an interviewer can follow how you worked.",
        reason: `Action is currently ${actionWords} ${actionWords === 1 ? "word" : "words"}.`,
      },
    };
  }

  if (resultWords < 5) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "result",
        headline: "Spell out what changed in Result",
        detail: "Add one sentence on who benefited, what shipped, or what you took away — without inventing numbers.",
        reason: `Result is currently ${resultWords} ${resultWords === 1 ? "word" : "words"}.`,
      },
    };
  }

  if (options.focusSkill && !mentionsSkill(combined, options.focusSkill)) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "action",
        headline: `Connect your answer to ${options.focusSkill}`,
        detail: `If you used ${options.focusSkill} (or a closely related method) in this story, name how you applied or learned it.`,
        reason: `The prompt asks about ${options.focusSkill}, which is not named in your draft yet.`,
      },
    };
  }

  if (wordCount > 260) {
    return {
      sections,
      missing,
      wordCount,
      suggestion: {
        targetSection: "situation",
        headline: "Trim setup so your Action and Result stand out",
        detail: "Shorten Situation or Task by a sentence or two so you can deliver the full answer comfortably in about 90 seconds.",
        reason: `Draft is ${wordCount} words (roughly over 2 minutes spoken).`,
      },
    };
  }

  return {
    sections,
    missing,
    wordCount,
    suggestion: {
      targetSection: "overall",
      headline: "Read it aloud once in your own words",
      detail: "All four STAR sections are filled in. Check that every detail is accurate and feels natural to say before your interview.",
      reason: `Situation, Task, Action and Result are all present (${wordCount} words).`,
    },
  };
}

// --- Session State & Export ---

export type QuestionProgress = {
  question: PracticeQuestion;
  currentDraft: StarDraft;
  firstDraft: StarDraft | null;
  revisedDraft: StarDraft | null;
  skipped: boolean;
};

export type PracticeSession = {
  role: string;
  example: string;
  context: PracticeContext;
  items: QuestionProgress[];
  activeIndex: number;
};

export function createPracticeSession(seed: PracticeBriefSeed = {}): PracticeSession {
  const questions = buildPracticeQuestions(seed);
  return {
    role: cleanText(seed.role ?? "", 340),
    example: cleanText(seed.example ?? "", 1000),
    context: seed.context ?? "general",
    items: questions.map((question) => ({
      question,
      currentDraft: emptyStarDraft(),
      firstDraft: null,
      revisedDraft: null,
      skipped: false,
    })),
    activeIndex: 0,
  };
}

export function bestDraftForItem(item: QuestionProgress): StarDraft | null {
  if (hasAnyDraftContent(item.revisedDraft)) return item.revisedDraft;
  if (hasAnyDraftContent(item.firstDraft)) return item.firstDraft;
  if (hasAnyDraftContent(item.currentDraft)) return item.currentDraft;
  return null;
}

export function formatSingleAnswer(prompt: string, draft: StarDraft): string {
  const lines = [prompt.trim()];
  for (const { key, label } of STAR_SECTIONS) {
    const value = draft[key].trim();
    if (value) lines.push(`${label}: ${value}`);
  }
  return lines.join("\n");
}

/**
 * Format a concise, reusable plain-text Question-and-Answer sheet.
 */
export function formatNotesSheet(session: Pick<PracticeSession, "role" | "example" | "items">): string {
  const header: string[] = ["Timley interview practice notes"];
  if (session.role.trim()) header.push(`Role: ${session.role.trim()}`);
  if (session.example.trim()) header.push(`Chosen example: ${session.example.trim()}`);

  const blocks: string[] = [header.join("\n")];
  let answeredCount = 0;

  session.items.forEach((item, index) => {
    const draft = bestDraftForItem(item);
    const title = `${index + 1}. ${item.question.prompt.trim()}`;
    if (!draft) {
      blocks.push(`${title}\n${item.skipped ? "(Skipped — revisit when ready)" : "(No notes drafted yet)"}`);
      return;
    }
    answeredCount += 1;
    const parts = [title];
    for (const { key, label } of STAR_SECTIONS) {
      const value = draft[key].trim();
      if (value) parts.push(`${label}: ${value}`);
    }
    blocks.push(parts.join("\n"));
  });

  if (answeredCount === 0) {
    blocks.push("Draft at least one answer to include your STAR notes here.");
  }

  return blocks.join("\n\n") + "\n";
}

// --- Safe Opt-in Storage Serialization ---

const MAX_FIELD_LEN = 2000;
const VALID_CONTEXTS = new Set<string>(["general", "career-fair", "class", "volunteering", "personal-project"]);
const VALID_SLOTS = new Set<string>(["shared-skill", "concrete-project", "trade-off"]);

function sanitizeStarDraft(raw: unknown): StarDraft | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const candidate = raw as Record<string, unknown>;
  const draft: StarDraft = {
    situation: typeof candidate.situation === "string" ? candidate.situation.slice(0, MAX_FIELD_LEN) : "",
    task: typeof candidate.task === "string" ? candidate.task.slice(0, MAX_FIELD_LEN) : "",
    action: typeof candidate.action === "string" ? candidate.action.slice(0, MAX_FIELD_LEN) : "",
    result: typeof candidate.result === "string" ? candidate.result.slice(0, MAX_FIELD_LEN) : "",
  };
  return draft;
}

export function serializePracticeSession(session: PracticeSession): string {
  return JSON.stringify({
    version: 1,
    role: session.role.slice(0, 340),
    example: session.example.slice(0, 1000),
    context: session.context,
    activeIndex: session.activeIndex,
    items: session.items.slice(0, 3),
  });
}

export function parsePracticeSession(raw: string | null | undefined): PracticeSession | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    if (obj.version !== 1 || !Array.isArray(obj.items) || obj.items.length !== 3) return null;
    const role = typeof obj.role === "string" ? obj.role.slice(0, 340) : "";
    const example = typeof obj.example === "string" ? obj.example.slice(0, 1000) : "";
    const context = typeof obj.context === "string" && VALID_CONTEXTS.has(obj.context)
      ? (obj.context as PracticeContext)
      : "general";
    const items: QuestionProgress[] = [];
    for (const rawItem of obj.items) {
      if (typeof rawItem !== "object" || rawItem === null || Array.isArray(rawItem)) return null;
      const item = rawItem as Record<string, unknown>;
      if (typeof item.question !== "object" || item.question === null || Array.isArray(item.question)) return null;
      const q = item.question as Record<string, unknown>;
      if (
        typeof q.id !== "string" ||
        typeof q.prompt !== "string" ||
        !q.prompt.trim() ||
        typeof q.slot !== "string" ||
        !VALID_SLOTS.has(q.slot)
      ) {
        return null;
      }
      const alternates = Array.isArray(q.alternates)
        ? q.alternates.filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0).slice(0, 8).map((entry) => entry.slice(0, 320))
        : [q.prompt.slice(0, 320)];
      const currentDraft = sanitizeStarDraft(item.currentDraft) ?? emptyStarDraft();
      const firstDraft = item.firstDraft === null ? null : sanitizeStarDraft(item.firstDraft);
      const revisedDraft = item.revisedDraft === null ? null : sanitizeStarDraft(item.revisedDraft);
      const parsedQuestion: PracticeQuestion = {
        id: q.id.slice(0, 64),
        slot: q.slot as QuestionSlot,
        slotLabel: typeof q.slotLabel === "string" ? q.slotLabel.slice(0, 80) : "Interview prompt",
        prompt: q.prompt.slice(0, 320),
        ...(typeof q.focusSkill === "string" && q.focusSkill ? { focusSkill: q.focusSkill.slice(0, 80) } : {}),
        alternates: alternates.length ? alternates : [q.prompt.slice(0, 320)],
        alternateIndex: typeof q.alternateIndex === "number" && Number.isInteger(q.alternateIndex) && q.alternateIndex >= 0
          ? q.alternateIndex % Math.max(1, alternates.length)
          : 0,
        ...(q.isCustom === true ? { isCustom: true } : {}),
      };
      items.push({
        question: parsedQuestion,
        currentDraft,
        firstDraft,
        revisedDraft,
        skipped: item.skipped === true,
      });
    }
    const activeIndex = typeof obj.activeIndex === "number" && Number.isInteger(obj.activeIndex) && obj.activeIndex >= 0 && obj.activeIndex < items.length
      ? obj.activeIndex
      : 0;
    return { role, example, context, items, activeIndex };
  } catch {
    return null;
  }
}
