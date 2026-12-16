"use client";

import { useEffect, useRef } from "react";
import { useSession } from "../account/session";
import { Icon } from "./Icon";
import { useSavedJobs } from "./saved-store";

const pages = [
  { href: "/", label: "Home", id: "home", icon: "home" },
  { href: "/jobs", label: "All jobs", id: "jobs", icon: "briefcase" },
  { href: "/today", label: "For you", id: "today", icon: "sun" },
  { href: "/saved", label: "My jobs", id: "saved", icon: "bookmark" },
  { href: "/inbox", label: "Inbox", id: "inbox", icon: "inbox" },
] as const;
const tools = [
  { href: "/pay", label: "Pay guide", id: "pay", icon: "money", hint: "Compare rates and estimate earnings" },
  { href: "/resume-match", label: "Résumé match", id: "match", icon: "document", hint: "Check your skills against a posting" },
  { href: "/autofill", label: "Application autofill", id: "autofill", icon: "sparkle", hint: "Fill out forms with your profile" },
  { href: "/practice", label: "Interview practice", id: "practice", icon: "chat", hint: "Rehearse an answer and refine it" },
] as const;

type Page = (typeof pages)[number]["id"] | (typeof tools)[number]["id"] | "alerts" | "account";

export function SiteHeader({ active }: { active?: Page }) {
  const { session } = useSession();
  const count = useSavedJobs().length;
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const node = menu.current;
    if (!node) return;
    function closeOutside(event: Event) {
      if (node?.open && event.target instanceof Node && !node.contains(event.target)) node.open = false;
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || !node?.open) return;
      node.open = false;
      node.querySelector("summary")?.focus();
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      document.removeEventListener("keydown", escape);
    };
  }, []);

  return (
    <header className="site-header">
      <a className="brand" href="/" aria-label="Timley home">Timley</a>
      <nav className="main-links" aria-label="Primary navigation">
        {pages.map(({ href, id, icon, label }) => (
          <a key={id} href={href} aria-current={active === id ? "page" : undefined}>
            <Icon name={icon} size={19} />{label}
            {id === "saved" && count > 0 && <span className="saved-count" aria-label={count + " tracked jobs"}>{count > 99 ? "99+" : count}</span>}
          </a>
        ))}
        <a href="/pay" className="desktop-pay" aria-current={active === "pay" ? "page" : undefined}>Pay guide</a>
      </nav>
      <div className="header-actions">
        <details className="tools-menu" ref={menu}>
          <summary className={tools.some(t => t.id === active) ? "current-tool" : undefined}>
            <Icon name="grid" />Tools<Icon name="down" size={15} />
          </summary>
          <div className="tools-links">
            {tools.map(({ href, label, hint, id, icon }) => (
              <a key={id} href={href} aria-current={id === active ? "page" : undefined}>
                <span><Icon name={icon} size={21} /></span>
                <span>{label}<small>{hint}</small></span>
              </a>
            ))}
          </div>
        </details>
        <a className="alert-link" href="/alerts" aria-current={active === "alerts" ? "page" : undefined} aria-label="Job alerts">
          <Icon name="bell" size={19} /><span>Job alerts</span>
        </a>
        <a href="/account" aria-current={active === "account" ? "page" : undefined}
          className="login-link">{session?.user ? <><Icon name="user" size={17} />My account</> : "Log in"}</a>
      </div>
    </header>
  );
}
