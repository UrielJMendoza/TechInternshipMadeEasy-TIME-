"use client";

import { useState } from "react";
import { comparisonFacts, comparisonPair, type TrackerEntry } from "@/lib/tracker";
import { Icon } from "./Icon";

export function CompareJobs({ entries, unavailable }: { entries: TrackerEntry[]; unavailable: string[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const pair = comparisonPair(entries, selected);
  if (!pair) return null;
  const left = comparisonFacts(pair[0], unavailable);
  const right = comparisonFacts(pair[1], unavailable);

  return (
    <details className="compare-jobs">
      <summary><Icon name="compare" size={20} />Compare two jobs <Icon name="down" /></summary>
      <table aria-label="Compare saved jobs">
        <thead>
          <tr>
            <th scope="col">Job</th>
            {pair.map(({ job }, column) => (
              <th key={column} scope="col">
                {entries.length > 2 && <select aria-label={column ? "Second job" : "First job"} value={job.id}
                  onChange={event => setSelected(pair.map((entry, i) => i === column ? event.target.value : entry.job.id))}>
                  {entries.map(({ job: option }) => (
                    <option key={option.id} value={option.id} disabled={option.id === pair[1 - column].job.id}>
                      {option.company} · {option.title}{option.location ? " · " + option.location : ""}
                    </option>
                  ))}
                </select>}
                <a href={"#listing-" + job.id}>{job.company} <Icon name="down" size={16} /><span>{job.title}</span></a>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(Object.keys(left) as (keyof typeof left)[]).map(key => {
            if (!left[key] && !right[key]) return null;
            const fallback = key === "Applied on" || key === "Follow-up" ? "Not set"
              : key === "Availability" || key === "Visa support" ? "Not confirmed" : "Not listed";
            return <tr key={key}>
              <th scope="row">{key}</th>
              <td>{left[key] || fallback}</td>
              <td>{right[key] || fallback}</td>
            </tr>;
          })}
        </tbody>
      </table>
    </details>
  );
}
