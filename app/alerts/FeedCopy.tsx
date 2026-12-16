"use client";
import { useRef, useState } from "react";

export function FeedCopy({ url }: { url: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("Feed URL copied");
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus("Select and copy the feed URL below");
    }
  }
  return (
    <div className="feed-copy">
      <label htmlFor="feed-url">Your feed URL</label>
      <input id="feed-url" ref={input} type="url" value={url} readOnly style={{ width: "100%", minWidth: 0 }} />
      <button className="button primary" type="button" onClick={copy}>Copy feed URL</button>
      <p role="status">{status}</p>
    </div>
  );
}
