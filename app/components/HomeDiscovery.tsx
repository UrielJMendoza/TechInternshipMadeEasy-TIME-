"use client";

import { useState } from "react";
import type { homeHighlights } from "@/lib/jobs/highlights";
import { FeedUpdate } from "./FeedUpdate";
import { PayStrip } from "./Pay";
import { SearchInput } from "@/app/components/SearchInput";
import { Icon } from "@/app/components/Icon";
import { FollowUps } from "@/app/components/SavedWorkflow";
import { SavedSearches } from "@/app/components/SavedSearches";
import { HomeFeed } from "@/app/components/HomeFeed";

type Highlights = ReturnType<typeof homeHighlights>;
function count(value: number) {
  return value.toLocaleString("en-US");
}

export function HomeDiscovery({ initial }: { initial: Highlights }) {
  const [data, setData] = useState(initial);
  const { week, total, summer, latest } = data;
  return (
    <>
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-intro">
          <a className="home-counts" href={week ? "/internships/new" : "/jobs"}>
            {week ? count(week) + " new this week" : "Browse student jobs"} <Icon name="arrow" size={15} />
          </a>
          <h1 id="home-title">Your next role,<br /><span>right on time.</span></h1>
          <p>Search <strong>{count(total)} internships and new-grad jobs</strong>.</p>
          <form className="home-search" action="/jobs" method="get" role="search">
            <SearchInput field="q" home />
            <SearchInput field="location" home />
            <button type="submit">Search jobs <Icon name="arrow" /></button>
          </form>
          <nav className="home-shortcuts" aria-label="Popular searches">
            {summer ?
              <a href={`/jobs?term=${summer}`}><Icon name="sun" />Summer {summer.slice(-4)}</a>
              : <a href="/jobs?level=internship"><Icon name="briefcase" />Internships</a>}
            <a href="/jobs?remote=true"><Icon name="laptop" />Remote</a>
            <a href="/jobs?pay=listed"><Icon name="money" />Pay listed</a>
            <a href="/jobs?level=new-grad"><Icon name="cap" />New grad</a>
            <a className="daily-link" href="/today"><Icon name="sparkle" /> For you</a>
          </nav>
        </div>
      </section>

      <div className="content-shell shortcuts">
        <FollowUps compact />
        <SavedSearches compact />
      </div>

      <HomeFeed latest={latest} through={data.through} update={
        <FeedUpdate<Highlights> url="/api/jobs/highlights?view=home" time={data} apply={setData} />
      } />
      <PayStrip data={data} />
    </>
  );
}
