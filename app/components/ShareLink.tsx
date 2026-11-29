"use client";

import { useEffect, useRef, useState } from "react";
import { shareUrl, type ShareCampaign } from "@/lib/site";

type ShareLinkProps = {
  path: string;
  title: string;
  campaign: ShareCampaign;
  label: string;
};

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const temporary = document.createElement("textarea");
    temporary.value = value;
    temporary.setAttribute("readonly", "");
    temporary.style.position = "fixed";
    temporary.style.opacity = "0";
    document.body.appendChild(temporary);
    temporary.select();
    const copied = document.execCommand("copy");
    temporary.remove();
    return copied;
  }
}

/**
 * Shares a page with the system share sheet where the browser has one (most
 * phones), and copies the link everywhere else. The link carries UTM tags.
 */
export function ShareLink({ path, title, campaign, label }: ShareLinkProps) {
  const [status, setStatus] = useState("");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function announce(message: string) {
    setStatus(message);
    window.clearTimeout(timer.current);
    if (message) timer.current = window.setTimeout(() => setStatus(""), 8000);
  }

  async function share() {
    const url = shareUrl(path, campaign);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        // The visitor closed the share sheet; nothing else to do.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    announce((await copyText(url)) ? "Link copied" : "Copy the address from your browser");
  }

  return (
    <div className="share-link">
      <button type="button" onClick={share}>{label}</button>
      <span className="share-status" role="status">{status}</span>
    </div>
  );
}
