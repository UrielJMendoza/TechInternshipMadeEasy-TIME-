import { getJobTerms, getNewThisWeek, getNewestPostedJobs, getPaySummary, type DemoSnapshot } from "./index";

export function homeHighlights(snapshot: DemoSnapshot) {
  const now = new Date(snapshot.asOf);
  const summer = getJobTerms(snapshot).find(term => term.startsWith("summer-") &&
    Number(term.slice(-4)) >= now.getUTCFullYear() + Number(now.getUTCMonth() >= 8));
  const week = getNewThisWeek({ snapshot, perDay: 1 });
  const companies = new Set<string>();
  const latest = getNewestPostedJobs({ limit: 60, snapshot }).filter(job => {
    if (companies.has(job.company)) return false;
    companies.add(job.company);
    return true;
  }).slice(0, 6);
  return { ...getPaySummary(snapshot), latest, summer, week: week.total };
}
