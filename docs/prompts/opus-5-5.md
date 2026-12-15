# Opus 5.5 · Build a reliable “new since my last visit” inbox

Work in UrielJMendoza/TechInternshipMadeEasy-TIME-. Start on the latest production branch, read README.md, CLAUDE.md, docs/operations.md and applicable AGENTS.md files, and inspect the current code and tests. Implement the feature end to end, preserving existing user data. Follow the repository’s release checks. Coordinate shared component edits if another branch changes the tracker.

## Problem to solve

Students check between classes, often on a phone. A rolling 24-hour filter can miss openings after a weekend and repeatedly show the same roles during the day. Give a returning student a trustworthy answer to “what appeared since I last checked, and which three roles should I open first?”

## Requirements

1. Inspect the canonical job model, firstSeenAt semantics, legacy ID mapping, lib/jobs/live.ts, API pagination, app/components/SavedSearches.tsx and app/today/Daily.tsx. Reuse the bounded public snapshot. No new whole-table scans, background scraping or importer changes.
2. Add an inbox for saved searches with an explicit starting point for first-time users. Support a seven-day catch-up after a break, show the timestamp covered by the last successful refresh and distinguish stale data from zero new results. Use discovery time and a stable ID tie-breaker. A date correction alone must never count as a new opening.
3. Merge duplicates across searches, explain the match, prioritize different employers and exclude already tracked or dismissed roles. Provide Save, Dismiss, Undo and Mark reviewed. Allow students to restore a dismissed item. Keep the existing filters and back links intact. Do not advance a review checkpoint on page load, partial pagination, an offline response, a canceled request or a failed refresh. Handle late-arriving rows and ID aliases.
4. Keep the free inbox browser-local by default. Handle multiple tabs, corrupted storage, clock changes, deleted searches and blocked storage. Preserve existing local keys and data. Preserve the existing passkey contract, which only syncs five filters. Never sync applications, notes, résumé text or employer links without separate explicit consent.
5. Make the feature discoverable on For you and Saved searches. Keep RSS working. Do not send mail, enroll users, charge anyone or add a fake checkout. Write a short experiment plan for a future paid instant-alert option. Define the numerator, denominator and observation window for return visits and clicks to newly matched jobs. Separate stated price interest from actual purchases. Specify how to measure without collecting personal query text.

## Verification

Add repeatable fixtures for same-timestamp roles, duplicate searches, weekend gaps, a role that arrives late, expired listings, aliases, a canceled second page and failed or stale refreshes. Test with 0, 1 and 12 searches on desktop and 320px mobile. Check keyboard use, accessible announcements, back navigation and network request bounds. Run the full test and Vercel checks in CLAUDE.md. Summarize the implementation, trade-offs, release state, remaining limitations and what evidence would justify offering a paid tier.
