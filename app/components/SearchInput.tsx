"use client";

import { useId, useRef, useState } from "react";
import { searchOptions, type Directory } from "@/lib/search-options";
import { Icon } from "./Icon";

// Both fields share one bounded directory. Keystrokes stay in the browser.
let pending: Promise<Directory> | undefined;
function getDirectory() {
  pending ??= fetch("/api/jobs/suggestions", { signal: AbortSignal.timeout(8000), referrerPolicy: "no-referrer" })
    .then(async response => {
      if (!response.ok) throw new Error();
      const data: Directory = await response.json();
      if (![data.titles, data.companies, data.places].every(items =>
        Array.isArray(items) && items.every(s => typeof s === "string"))) throw new Error();
      return data;
    }).catch(error => {
      pending = undefined;
      throw error;
    });
  return pending;
}

type Props = { field: "q" | "location"; initial?: string; home?: boolean };

export function SearchInput({ field, initial = "", home }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [data, setData] = useState<Directory>();
  const [text, setText] = useState(initial);
  const [expanded, setExpanded] = useState(false);
  const [active, setActive] = useState(-1);
  const options = expanded && data ? searchOptions(data, field, text) : [];
  const open = options.length > 0;
  const location = field === "location";
  function start() {
    setActive(-1);
    setExpanded(true);
    if (!data) void getDirectory().then(setData).catch(() => { /* Keep the native search form usable. */ });
  }
  function close() {
    setExpanded(false);
    setActive(-1);
  }
  function pick(name: string) {
    setText(name);
    input.current?.focus({ preventScroll: true });
    close();
  }
  return <div className={"suggest-field " + (location ? "place-query" : "role-query")}>
    <label>
      <Icon name={location ? "pin" : "search"} size={21} />
      <span className="sr-only">{location ? "Location" : "Search by title, company or keyword"}</span>
      <input ref={input} name={field} value={text} id={home && !location ? "home-job-search" : undefined}
        type={location ? "text" : "search"} placeholder={location ? "City or state" : "Job title or company"}
        autoComplete="off" maxLength={location ? 80 : 120} enterKeyHint="search"
        role="combobox" aria-autocomplete="list" aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? listId + "-" + active : undefined}
        onFocus={start} onClick={() => { if (!expanded) start(); }}
        onChange={event => { setText(event.target.value); setActive(-1); setExpanded(true); }}
        onBlur={close} onKeyDown={event => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape" && expanded) {
            event.preventDefault();
            close();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (!open) return start();
            const next = event.key === "ArrowDown" ? (active + 1) % options.length :
              active <= 0 ? options.length - 1 : active - 1;
            setActive(next);
            document.getElementById(listId + "-" + next)?.scrollIntoView({ block: "nearest", behavior: "instant" });
          } else if (event.key === "Enter" && options[active]) {
            event.preventDefault();
            pick(options[active].name);
          }
        }} />
    </label>
    {open && <div className="suggest-panel">
      <p>{text.trim() ? "Suggestions" : location ? "Common locations" : "From current listings"}</p>
      <ul role="listbox" id={listId} aria-label={location ? "Location suggestions" : "Job suggestions"}>
        {options.map(({ name, kind }, index) =>
          // Keyboard selection stays on the combobox via aria-activedescendant.
          // eslint-disable-next-line jsx-a11y/click-events-have-key-events
          <li key={kind + name} id={listId + "-" + index} role="option" aria-selected={active === index}
            onMouseDown={event => event.preventDefault()} onClick={() => pick(name)}>
            <Icon name={kind === "Role" ? "briefcase" : kind === "Company" ? "building" : "pin"} size={17} />
            <span>{name}</span><small>{kind}</small>
          </li>)}
      </ul>
    </div>}
  </div>;
}
