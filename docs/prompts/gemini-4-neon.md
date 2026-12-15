# Gemini 4 Neon · Build an interview practice room for Timley

Work directly in UrielJMendoza/TechInternshipMadeEasy-TIME-. Inspect the current production branch and read README.md, CLAUDE.md, docs/operations.md and applicable AGENTS.md files first. Implement one finished, student-facing product improvement. Follow the repository’s release process and preserve other contributors’ work.

## Outcome

A sophomore with no formal work experience has ten minutes before class. Starting from a role or an application brief, they should be able to practice a real answer, see a specific way to improve it, try again and leave with interview notes they can reuse. Keep the interface calm and light, with Timley’s blue paper plane, existing type, clear keyboard focus and one primary action per screen.

## Build it

1. Inspect app/resume-match/Match.tsx, lib/resume-match.ts, app/today/Daily.tsx and the existing tracker. Add a Practice action beside the interview questions and a standalone entry point from My jobs. Reuse the selected role and the student’s chosen example. Keep private text out of URLs, referrers, requests and analytics.
2. Offer a short set of three questions, one at a time. Tie one to a skill mentioned in both texts, one to a concrete project and one to a trade-off or learning gap. Support a blank-state path for career fairs, classes, volunteering and personal projects. Let the student change questions.
3. Build a text-first practice view with an optional 90-second timer, pause, resume and reset. Use elapsed time so background tabs do not distort it. Never erase a draft on timeout. Let the student practice untimed. No microphone or camera permission.
4. Give each response a Situation, Task, Action and Result outline. Offer one transparent, actionable suggestion based on missing sections. Show the first and revised versions side by side on a laptop and stacked on mobile. Avoid numeric hiring scores, invented accomplishments and generic praise.
5. Let users copy or download a concise question-and-answer sheet. Keep drafts in memory unless they choose to remember them on the device. Include clear and delete controls and graceful handling of blocked storage. Keep the current free workflows usable. Leave pricing and account sync unchanged.
6. Design for 320px phones, long company names, desktop, reduced motion and keyboard-only use. Match the existing visual system. Use meaningful illustrations only where they clarify a state.

## Verify and deliver

Add focused automated tests for timekeeping, editing, feedback and exports. Exercise start, pause, tab switch, retry, skip, timeout, reload, deletion, clipboard failure and blocked storage in a real browser. Verify that a unique fictional answer never appears in request URLs, bodies or logs. Run lint, type checking, npm test and the Vercel artifact checks from CLAUDE.md. Report exactly what shipped, evidence from desktop and mobile, any open issues and a way to measure repeat practice without collecting answers. Do not claim a conversion lift without observations.
