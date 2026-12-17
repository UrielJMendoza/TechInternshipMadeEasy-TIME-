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
          <div className="board-heading">
            <h1 id="home-title">Internships &amp; new grad jobs</h1>
            <p>
              <a href="/jobs">{count(total)} listings</a>
              {week > 0 && <a href="/internships/new">{count(week)} new this week <Icon name="arrow" size={16} /></a>}
            </p>
          </div>
          <form className="home-search" action="/jobs" method="get" role="search">
            <SearchInput field="q" home />
            <SearchInput field="location" home />
            <button type="submit">Search jobs</button>
          </form>
          <nav className="home-shortcuts" aria-label="Popular searches">
            {summer ?
              <a href={`/jobs?term=${summer}`}>Summer {summer.slice(-4)}</a>
              : <a href="/jobs?level=internship">Internships</a>}
            <a href="/jobs?level=new-grad">New grad</a>
            <a href="/jobs?remote=true">Remote</a>
            <a href="/jobs?fresh=true">Last 24h</a>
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
