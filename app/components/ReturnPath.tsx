"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { jobDetailHref, returnPathFromFragment } from "@/lib/navigation/job-return-path";

const unchanging = () => () => {};
let returnPath: string | undefined;

/**
 * The page a visitor opened this job from. It is read once per page load, so
 * following the skip link, which replaces the fragment, does not lose it.
 */
function useReturnPath(): string {
  return useSyncExternalStore(
    unchanging,
    () => returnPath ??= returnPathFromFragment(window.location.hash),
    () => "/jobs",
  );
}

const labels = [
  ["/saved", "Back to tracker"],
  ["/today", "Back to daily picks"],
  ["/inbox", "Back to inbox"],
] as const;

export function BackLink() {
  const path = useReturnPath();
  return (
    <a className="back-link" href={path}>
      <span aria-hidden="true">←</span> {labels.find(([start]) => path.startsWith(start))?.[1] ?? "Back to job results"}
    </a>
  );
}

export function RelatedJobLink({ jobId, children }: { jobId: string; children: ReactNode }) {
  return <a href={jobDetailHref(jobId, useReturnPath())}>{children}</a>;
}
