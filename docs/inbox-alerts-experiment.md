# Experiment plan: paid instant alerts

Status: plan only. Nothing in this change sends mail or push notifications, enrolls anyone, collects payment or shows a checkout. The free inbox at `/inbox` stays free and browser-local.

## Question

Would students pay for alerts that arrive within minutes of Timley discovering a role, compared with checking the free inbox between classes?

Instant alerts only add value if speed matters. The free inbox already answers "what's new since I last looked", so the experiment has to show three things. Students come back to the inbox, they open new matches, and they act late often enough that a faster alert would help.

## Metrics

All counts are aggregate. No event carries saved-search text, job IDs, employer names, a user ID, a cookie or an IP-derived ID. Properties are fixed enums computed in the browser from local state.

| Metric | Numerator | Denominator | Window |
|---|---|---|---|
| Return visits | Inbox views where the browser's own last completed review was 1 to 7 days earlier (`since_review` bucket `1d`, `2-3d` or `4-7d`) | Inbox views with at least one saved search | Rolling 28 complete days |
| Opens of new matches | Inbox views in which the student opened at least one listed role (job page, Apply or Save) | Inbox views that showed at least one new role | Same 28 days. An open counts only within the same page view |
| Top-three usefulness | Views where the first open was one of "Open these first" | Views with at least one open | Same 28 days |
| Delay to open | Opens bucketed by time from Timley's discovery to the open (`<1h`, `1-6h`, `6-24h`, `>24h`) | All opens | Same 28 days |

The return-visit numerator is a share of views, not a cohort retention curve. Without an identifier it cannot follow one student across days, and that is deliberate. To reduce double counting, the browser sends at most one `view` per page load and one `open` per page view.

Planned events (not implemented):

- `inbox_view { searches: "1" | "2-3" | "4-12", since_review: "first" | "<1d" | "1d" | "2-3d" | "4-7d" | ">7d", new: "0" | "1-5" | "6-20" | "21+", stale: "yes" | "no" }`
- `inbox_open { rank: "top3" | "other", delay: "<1h" | "1-6h" | "6-24h" | ">24h" }`

Collect them the way `POST /api/prep-feedback` works: a same-origin route with a 64-byte body that accepts only these enum values and stores hourly totals through a write-only RPC. A global hourly cap bounds abuse. The data is a signal, not an audit trail.

## Price interest versus purchases

- **Stated interest:** a single optional question, shown after the student marks the inbox reviewed at least three times: "Would you pay $3/month for alerts within 15 minutes of a new match?" The answers are Yes, Maybe and No. Store only hourly totals, as with the prep price survey. Report it separately and never call it conversion.
- **Actual purchases:** only a real, reviewed checkout can measure these: completed paid subscriptions divided by unique checkout starts over 30 days, plus refunds and cancellations at 30 and 60 days. No fake door, waitlist enrollment or "coming soon" payment button may stand in for it.

## Evidence that would justify a paid tier

Over at least four weeks and 1,000 qualifying inbox views:

1. At least 35% of inbox views are return visits within 7 days of a review.
2. At least 25% of views that show new roles lead to an open, and top-three picks get at least half of the first opens.
3. At least 30% of opens happen more than 24 hours after discovery. That is the gap an instant alert would close.
4. At least 15% Yes among at least 300 stated-interest answers.

If all four hold, run a small paid pilot with an opt-in, a real checkout, easy cancellation and a refund policy. Judge the paid tier only on purchases and 60-day retention from that pilot. If any condition fails, keep improving the free inbox instead.

## Guardrails

- The free inbox, RSS feeds and saved searches never lose features to make the paid tier look better.
- Passkey sync stays limited to the five daily-pick filters. Saved searches, inbox state, applications, notes, résumé text and employer links are not synced without a separate, explicit consent step.
- Alerts require an explicit opt-in per channel and a one-click unsubscribe.
