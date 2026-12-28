"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Icon } from "./Icon";

export type FeedTime = { through: string; cached: boolean };

const interval = 5 * 60_000;
const stamp = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC",
});

type Props<T extends FeedTime> = {
  time: FeedTime;
  url: string;
  apply: (value: T) => void;
  paused?: boolean;
  protectResults?: boolean;
};

// A single request per interval, even if the browser dispatches focus and
// visibilitychange together. Keep the displayed timestamp on network errors.
export function FeedUpdate<T extends FeedTime>({ time, url, apply, paused, protectResults }: Props<T>) {
  const [status, setStatus] = useState<"idle" | "busy" | "failed" | "checked">("idle");
  const [local, setLocal] = useState(false);
  const check = useRef<() => void>(() => {});
  const blocked = useEffectEvent((manual: boolean) => paused ||
    (!manual && protectResults && (window.scrollY > 260 || !!document.activeElement?.closest(".job-card"))) || !!document.querySelector("dialog[open], .apply-check"));
  // A shared cache can answer with a copy older than this page. Keep the newer one.
  const accept = useEffectEvent((value: T) => {
    if (Date.parse(value.through) >= Date.parse(time.through)) apply(value);
  });
  // The page itself can come from a shared cache, so check sooner if it is old.
  const arrivedStale = useEffectEvent(() => Date.now() - Date.parse(time.through) > 2 * interval);

  useEffect(() => {
    let due = arrivedStale() ? 0 : Date.now() + interval;
    let request: AbortController | undefined;
    let disposed = false;
    async function run(manual = false) {
      if (disposed || request || document.hidden || blocked(manual)) return;
      if (!manual && (Date.now() < due || !navigator.onLine)) return;
      due = Date.now() + interval;
      request = new AbortController();
      const timeout = setTimeout(() => request?.abort(), 15_000);
      setStatus("busy");
      try {
        const res = await fetch(url, { signal: request.signal });
        if (!res.ok) throw new Error("Refresh failed");
        const data = await res.json();
        if (!Number.isFinite(Date.parse(data.through)) || typeof data.cached !== "boolean") throw new Error("Bad timestamp");
        if (disposed) return;
        if (blocked(manual)) { due = 0; setStatus("idle"); return; }
        accept(data);
        setStatus("checked");
      } catch {
        if (!disposed) { setStatus("failed"); due = Date.now() + 60_000; }
      } finally {
        clearTimeout(timeout);
        request = undefined;
      }
    }
    const resume = () => { void run(); };
    check.current = () => { void run(true); };
    const ready = requestAnimationFrame(() => setLocal(true));
    const first = setTimeout(resume, 1_500);
    const timer = setInterval(resume, 30_000);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("focus", resume);
    window.addEventListener("online", resume);
    return () => {
      disposed = true;
      request?.abort();
      clearTimeout(first);
      clearInterval(timer);
      cancelAnimationFrame(ready);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("focus", resume);
      window.removeEventListener("online", resume);
    };
  }, [url]);

  const date = new Date(time.through);
  return <button className="feed-update" type="button" onClick={() => check.current()}
    disabled={status === "busy" || paused} aria-live="polite"
    title={paused ? "Updates paused while browsing" : "Checks every five minutes while open. Click to check now."}>
    <Icon name="refresh" size={15} />
    {status === "failed" ? "Update failed · Retry" : status === "busy" ? "Checking…" :
      <>{time.cached ? "Snapshot" : status === "checked" ? "Checked" : "As of"}{" "}
        <time dateTime={time.through}>{local ? date.toLocaleString("en-US", {
          month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
        }) : stamp.format(date) + " UTC"}</time></>}
  </button>;
}
