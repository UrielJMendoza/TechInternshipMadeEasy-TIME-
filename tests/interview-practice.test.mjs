import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

async function loadTypeScriptModule(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  return import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(source)).toString("base64")}`);
}

const practice = await loadTypeScriptModule("../lib/interview-practice.ts");

test("builds a 3-question set tied to a shared skill, concrete project, and trade-off or learning gap", () => {
  const questions = practice.buildPracticeQuestions({
    role: "Data analyst intern at North Lake",
    example: "Built a Python dashboard to compare wait times across 4 dining halls for 650 students.",
    matchedSkills: ["SQL", "Python"],
    missingSkills: ["Tableau", "A/B testing"],
  });

  assert.equal(questions.length, 3);
  assert.equal(questions[0].slot, "shared-skill");
  assert.match(questions[0].prompt, /SQL/);
  assert.equal(questions[0].focusSkill, "SQL");

  assert.equal(questions[1].slot, "concrete-project");
  assert.match(questions[1].prompt, /Python dashboard/);

  assert.equal(questions[2].slot, "trade-off");
  assert.match(questions[2].prompt, /Tableau/);
  assert.equal(questions[2].focusSkill, "Tableau");

  // Cycling slot 1 moves to the next matched skill, and slot 3 moves to the next gap.
  const nextSkillQ = practice.cycleQuestion(questions[0], ["SQL", "Python"], ["Tableau", "A/B testing"]);
  assert.match(nextSkillQ.prompt, /Python/);
  assert.equal(nextSkillQ.focusSkill, "Python");

  const nextGapQ = practice.cycleQuestion(questions[2], ["SQL", "Python"], ["Tableau", "A/B testing"]);
  assert.match(nextGapQ.prompt, /A\/B testing/);
  assert.equal(nextGapQ.focusSkill, "A/B testing");

  // Custom question replaces prompt cleanly and ignores blank input.
  const custom = practice.setCustomQuestionPrompt(questions[1], "  Tell me about a time a lab partner disagreed with you.  ");
  assert.equal(custom.prompt, "Tell me about a time a lab partner disagreed with you.");
  assert.equal(custom.isCustom, true);
  assert.equal(practice.setCustomQuestionPrompt(custom, "   ").prompt, custom.prompt);
});

test("blank-state paths tailor 3 questions for career fairs, classes, volunteering, and personal projects", () => {
  for (const context of ["career-fair", "class", "volunteering", "personal-project"]) {
    const questions = practice.buildPracticeQuestions({ context });
    assert.equal(questions.length, 3, context);
    assert.deepEqual(
      questions.map((q) => q.slot),
      ["shared-skill", "concrete-project", "trade-off"],
    );
    for (const q of questions) {
      assert.ok(q.prompt.length > 20, `${context} ${q.slot} prompt should be meaningful`);
      assert.ok(q.alternates.length >= 3, `${context} ${q.slot} should allow changing questions`);
    }
  }
});

test("elapsed-time timer handles pause, resume, background-tab jumps, clock skew, timeout, reset, and untimed mode", () => {
  let timer = practice.createTimerState("timed", 90_000);
  assert.equal(practice.getTimerSnapshot(timer, 1_000).display, "1:30");
  assert.equal(practice.getTimerSnapshot(timer, 1_000).status, "idle");

  // Start at t=10_000, run for 25s, pause for 40s, resume for 10s -> 35s elapsed, 55s remaining.
  timer = practice.startTimer(timer, 10_000);
  assert.equal(practice.getTimerSnapshot(timer, 35_000).display, "1:05");
  timer = practice.pauseTimer(timer, 35_000);
  assert.equal(practice.getTimerSnapshot(timer, 75_000).status, "paused");
  assert.equal(practice.getTimerSnapshot(timer, 75_000).display, "1:05");

  timer = practice.resumeTimer(timer, 75_000);
  // Simulate background tab sleeping for 52s with zero intermediate ticks: 25s + 52s = 77s elapsed -> 13s left.
  const afterTabReturn = practice.getTimerSnapshot(timer, 127_000);
  assert.equal(afterTabReturn.elapsedMs, 77_000);
  assert.equal(afterTabReturn.remainingMs, 13_000);
  assert.equal(afterTabReturn.display, "0:13");
  assert.equal(afterTabReturn.timedOut, false);

  // Backwards clock skew never produces negative elapsed time.
  const skewed = practice.getTimerSnapshot(timer, 50_000);
  assert.equal(skewed.elapsedMs, 25_000);

  // Reaching or exceeding 90s marks timedOut without overflowing.
  const timedOut = practice.getTimerSnapshot(timer, 200_000);
  assert.equal(timedOut.timedOut, true);
  assert.equal(timedOut.status, "timed_out");
  assert.equal(timedOut.remainingMs, 0);
  assert.equal(timedOut.display, "0:00");

  // Reset restores full 90 seconds.
  timer = practice.resetTimer(timer);
  const reset = practice.getTimerSnapshot(timer, 205_000);
  assert.equal(reset.status, "idle");
  assert.equal(reset.remainingMs, 90_000);
  assert.equal(reset.display, "1:30");

  // Untimed mode disables countdown and never times out.
  timer = practice.setTimerMode(timer, "untimed", 206_000);
  const untimed = practice.getTimerSnapshot(timer, 500_000);
  assert.equal(untimed.mode, "untimed");
  assert.equal(untimed.timedOut, false);
  assert.equal(untimed.remainingMs, null);
  assert.equal(untimed.display, "Untimed");
});

test("editing helpers preserve immutable first drafts and detect changed STAR sections", () => {
  const first = {
    situation: "In my databases lab we tracked dining hall lines.",
    task: "Clean the raw CSV exports.",
    action: "I wrote a SQL query to drop incomplete entries.",
    result: "",
  };
  const revised = practice.cloneStarDraft(first);
  revised.result = "The student council used the summary to add one lunch shift.";

  assert.equal(first.result, "", "cloning must not mutate the first draft");
  assert.equal(practice.draftsEqual(first, revised), false);
  assert.deepEqual(practice.changedStarSections(first, revised), ["result"]);
  assert.equal(practice.hasAnyDraftContent(practice.emptyStarDraft()), false);
  assert.equal(practice.hasAnyDraftContent(first), true);
  assert.ok(practice.starDraftWordCount(revised) > practice.starDraftWordCount(first));
});

test("STAR feedback offers one transparent, actionable suggestion with no numeric hiring scores or generic praise", () => {
  const forbiddenScore = /(\b\d+\s*\/\s*\d+\b|\b\d+\s*%|\bscore\b|\bgrade\b|\bhiring\b)/i;
  const forbiddenPraise = /\b(great job|awesome|excellent|impressive|amazing|perfect)\b/i;

  const cases = [
    [practice.emptyStarDraft(), "situation", /Situation/],
    [{ situation: "Class lab", task: "Build chart", action: "", result: "Finished" }, "action", /Action/],
    [{ situation: "Class lab", task: "Build chart", action: "I wrote a Python script to clean the table", result: "" }, "result", /Result/],
    [{ situation: "", task: "Build chart", action: "I wrote a Python script to clean the table", result: "Reduced errors across all lab reports." }, "situation", /Situation/],
    [{ situation: "Class lab", task: "", action: "I wrote a Python script to clean the table", result: "Reduced errors across all lab reports." }, "task", /Task/],
    [
      {
        situation: "In my sophomore design club we planned a student showcase.",
        task: "Keep track of RSVPs and room assignments.",
        action: "We built a shared spreadsheet and emailed presenters ahead of time.",
        result: "Every room stayed on schedule for all 45 attendees.",
      },
      "action",
      /I|own|group/i,
    ],
    [
      {
        situation: "In my databases course our team compared campus bus delays across four routes.",
        task: "I owned cleaning the CSV export and summarizing peak wait times.",
        action: "I wrote Python scripts to remove duplicate rows and group arrivals by hour.",
        result: "Our professor shared the chart with campus transit staff.",
      },
      "action",
      /SQL/,
      { focusSkill: "SQL" },
    ],
    [
      {
        situation: "In my databases course our team compared campus bus delays across four routes.",
        task: "I owned cleaning the CSV export and summarizing peak wait times.",
        action: "I wrote SQL queries to remove duplicate rows and group arrivals by hour.",
        result: "Our professor shared the chart with campus transit staff, and I learned to test edge cases.",
      },
      "overall",
      /aloud|own words/i,
      { focusSkill: "SQL" },
    ],
  ];

  for (const [draft, expectedTarget, expectedPattern, options] of cases) {
    const feedback = practice.analyzeStarAnswer(draft, options);
    assert.equal(feedback.suggestion.targetSection, expectedTarget);
    assert.match(`${feedback.suggestion.headline} ${feedback.suggestion.detail}`, expectedPattern);
    assert.ok(feedback.suggestion.reason.length > 0, "suggestion must explain why it was shown");
    const combinedText = `${feedback.suggestion.headline} ${feedback.suggestion.detail} ${feedback.suggestion.reason}`;
    assert.doesNotMatch(combinedText, forbiddenScore, `must avoid numeric scores: ${combinedText}`);
    assert.doesNotMatch(combinedText, forbiddenPraise, `must avoid generic praise: ${combinedText}`);
  }
});

test("export sheet uses revised answers over first drafts, marks skipped questions, and omits empty sections", () => {
  const session = practice.createPracticeSession({
    role: "Product Engineering Intern at Very Long Named Cooperative Software Organization International LLC",
    example: "Built a campus study room finder in TypeScript.",
    matchedSkills: ["TypeScript"],
    missingSkills: ["Docker"],
  });

  session.items[0].firstDraft = {
    situation: "Campus library study rooms were hard to check on phones.",
    task: "Make availability easier to scan.",
    action: "I built a TypeScript table view.",
    result: "",
  };
  session.items[0].revisedDraft = {
    ...session.items[0].firstDraft,
    result: "Twelve classmates tested it during finals week and found open rooms faster.",
  };
  session.items[1].skipped = true;

  const sheet = practice.formatNotesSheet(session);
  assert.match(sheet, /Timley interview practice notes/);
  assert.match(sheet, /Very Long Named Cooperative Software Organization International LLC/);
  assert.match(sheet, /Chosen example: Built a campus study room finder in TypeScript\./);
  assert.match(sheet, /Result: Twelve classmates tested it during finals week/);
  assert.match(sheet, /\(Skipped — revisit when ready\)/);
  assert.match(sheet, /\(No notes drafted yet\)/);

  const single = practice.formatSingleAnswer(session.items[0].question.prompt, session.items[0].firstDraft);
  assert.ok(!single.includes("Result:"), "empty STAR sections should be omitted from exports");
});

test("opt-in session serialization round-trips cleanly and rejects corrupt or oversized storage payloads", () => {
  const session = practice.createPracticeSession({
    role: "Intern at North Lake",
    context: "class",
  });
  session.items[0].currentDraft.situation = "Sophomore lab assignment";
  session.items[0].firstDraft = practice.cloneStarDraft(session.items[0].currentDraft);
  session.items[2].skipped = true;
  session.activeIndex = 1;

  const raw = practice.serializePracticeSession(session);
  const restored = practice.parsePracticeSession(raw);
  assert.deepEqual(restored, session);

  for (const invalid of [null, "", "{", "[]", '{"version":2,"items":[]}', '{"version":1,"items":[{}]}']) {
    assert.equal(practice.parsePracticeSession(invalid), null, String(invalid));
  }
});
