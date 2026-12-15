"use client";

import { useState } from "react";

const key = "timley:prep-poll:v1";

export function Feedback() {
  const [status, setStatus] = useState(() => {
    try { return localStorage.getItem(key) ? "hidden" : ""; }
    catch { return ""; }
  });
  function finish(next: string) {
    try { localStorage.setItem(key, "done"); } catch { /* Keep this visit usable. */ }
    setStatus(next);
  }
  async function answer(value: string) {
    setStatus("sending");
    try {
      const response = await fetch("/api/prep-feedback", {
        method: "POST", headers: { "Content-Type": "application/json" }, credentials: "omit",
        body: JSON.stringify({ answer: value }), signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error();
      finish("sent");
    } catch { setStatus("failed"); }
  }
  if (status === "hidden") return null;
  if (status === "sent") return <p role="status">Thanks for helping shape Timley.</p>;
  return <section className="match-tally prep-poll" aria-labelledby="prep-poll">
    <h3 id="prep-poll">Would you pay $5 a month for résumé matching and interview prep?</h3>
    <p>Optional research. We only count your choice. There’s no signup or charge.</p>
    <div className="pick-chips">
      {["Yes", "Maybe", "No"].map(name =>
        <button key={name} type="button" disabled={status === "sending"} onClick={() => answer(name.toLowerCase())}>{name}</button>)}
      <button type="button" disabled={status === "sending"} onClick={() => finish("hidden")}>Dismiss</button>
    </div>
    {status === "failed" && <p role="alert">Couldn’t record your answer. Try again or dismiss.</p>}
  </section>;
}
