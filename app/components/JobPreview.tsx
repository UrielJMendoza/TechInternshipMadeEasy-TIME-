"use client";

import { ListingEarnings } from "@/app/components/Pay";
import { useEffect, useRef, useState } from "react";
import { trackerDate, visaLabel } from "@/lib/tracker";
import { payLabel } from "./job-format";
import { jobDetailHref } from "@/lib/navigation/job-return-path";
import type { JobCardData } from "./job-types";
import { Icon } from "./Icon";
import { CompanyLogo } from "./CompanyLogo";
import { JobActions } from "./JobActions";
import { Recency } from "./Recency";

// Share one native modal across the whole list, including newly loaded pages.
export function useJobPreview(jobs: JobCardData[], returnTo: string) {
  const [selected, select] = useState("");
  const index = selected ? jobs.findIndex(job => job.id === selected) : -1;
  return {
    showPreview: select,
    dialog: index < 0 ? null : (
      <JobPreview jobs={jobs} index={index} select={select} returnTo={returnTo} />
    ),
  };
}

function JobPreview({ jobs, index, select, returnTo }: {
  jobs: JobCardData[];
  index: number;
  select: (id: string) => void;
  returnTo: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const job = jobs[index];
  const visa = visaLabel(job) ?? "Not confirmed";
  const date = trackerDate(job.deadline);
  const context = "?job=" + encodeURIComponent(job.id);
  useEffect(() => {
    const node = modal.current;
    if (!node) return;
    function dismissBackdrop(event: MouseEvent) {
      if (event.target === node) node?.close();
    }
    node.addEventListener("click", dismissBackdrop);
    node.showModal();
    return () => {
      node.removeEventListener("click", dismissBackdrop);
      node.close();
    };
  }, []);
  function step(direction: number) {
    const next = jobs[index + direction];
    if (next) select(next.id);
  }

  useEffect(() => {
    const node = modal.current;
    function onArrow(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const next = jobs[index + (event.key === "ArrowLeft" ? -1 : 1)];
      if (next) {
        // Keep focus in the dialog if its scroll region or actions get replaced.
        node?.querySelector<HTMLButtonElement>(`[aria-keyshortcuts="${event.key}"]`)?.focus();
        select(next.id);
      }
    }
    node?.addEventListener("keydown", onArrow);
    return () => node?.removeEventListener("keydown", onArrow);
  }, [index, jobs, select]);

  return (
    <dialog ref={modal} className="job-preview" aria-labelledby="preview-title"
      onClose={event => { if (!event.currentTarget.open) select(""); }}>
      <div className="preview-panel">
        <div className="preview-bar">
          <button type="button" aria-label="Close preview" onClick={() => modal.current?.close()}><Icon name="close" size={22} /></button>
          <span aria-live="polite">{index + 1} of {jobs.length}<span className="sr-only">, {job.title} at {job.company}</span></span>
          <button type="button" aria-label="Previous job" aria-keyshortcuts="ArrowLeft" aria-disabled={!index} onClick={() => step(-1)}><Icon name="arrow" /></button>
          <button type="button" aria-label="Next job" aria-keyshortcuts="ArrowRight" aria-disabled={index === jobs.length - 1} onClick={() => step(1)}><Icon name="arrow" /></button>
        </div>
        {/* The scrollable region needs a tab stop for Page Up and Page Down. */}
        {/* eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex */}
        <div className="preview-body" key={job.id} tabIndex={0} role="region" aria-label="Job information">
          <div className="employer">
            <CompanyLogo company={job.company} domain={job.companyDomain} />
            <div><strong>{job.company}</strong>
              <Recency kind={job.freshnessKind} label={job.freshnessLabel} timestamp={job.postedAt ?? job.firstSeenAt} precision={job.postedAtPrecision} />
            </div>
          </div>
          <h2 id="preview-title">{job.title}</h2>
          <p className="listing-place"><Icon name="pin" />{job.location}</p>
          {job.possiblyClosed && <p className="job-title-note stale-note">Posted 60+ days ago, may be closed</p>}
          {job.titleIncomplete && <p className="job-title-note">Source title appears shortened</p>}
          {job.eligibilityNeedsReview && <p className="job-title-note">Check graduate eligibility with the employer.</p>}
          <dl>
            <div><dt>Level</dt><dd>{job.roleLevel}</dd></div>
            {job.workplace !== "Not confirmed" && <div><dt>Workplace</dt><dd>{job.workplace}</dd></div>}
            {job.compensation && <div><dt>Pay</dt><dd>{payLabel(job) ?? job.compensation}</dd></div>}
            {date && <div><dt>Apply by</dt><dd><time dateTime={job.deadline}>{date}</time></dd></div>}
            {job.degrees?.length ? <div><dt>Degrees</dt><dd>{job.degrees.join(", ")}</dd></div> : null}
            <div><dt>Visa support</dt><dd>{visa}</dd></div>
          </dl>
          {job.payScale && <ListingEarnings key={job.id} scale={job.payScale} />}
          {job.summary && <p>{job.summary}</p>}
          {job.requirements?.length ? <>
            <h3>Requirements</h3>
            <ul>{job.requirements.map((item, i) => <li key={i}>{item}</li>)}</ul>
          </> : null}
          <p>Check the employer’s page for full requirements and the closing date.</p>
          <a className="full-listing" href={jobDetailHref(job.id, returnTo + "#listing-" + job.id)}>Full listing <Icon name="arrow" /></a>
          <h3>Get ready</h3>
          <nav aria-label="Application tools">
            <a href={"/resume-match" + context}><Icon name="document" />Match my résumé <Icon name="arrow" /></a>
            <a href={"/practice" + context}><Icon name="chat" />Practice an interview <Icon name="arrow" /></a>
            <a href="/autofill"><Icon name="form" />Set up application autofill <Icon name="arrow" /></a>
          </nav>
        </div>
        <div className="preview-footer" key={"actions-" + job.id}>
          <JobActions job={job} detail />
        </div>
      </div>
    </dialog>
  );
}
