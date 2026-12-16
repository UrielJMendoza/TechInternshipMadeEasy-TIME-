"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "../components/Icon";
import { authenticate } from "../today/account";
import { preferences } from "@/supabase/functions/matches/preferences";
import { requestAccount, refreshAccount, useSession } from "./session";
import { CloudLibrary } from "./CloudLibrary";

type Mode = "login" | "register" | "recover";
const labels = { login: "Log in", register: "Create account", recover: "Reset password" };

function dailyFilters() {
  try {
    const saved = preferences(JSON.parse(localStorage.getItem("timley:daily:v1") ?? "null"));
    if (saved) return saved;
  } catch { /* The account can start with default preferences. */ }
  return { field: "all", role: "internship", remote: false, location: "", keyword: "" } as const;
}

export function Account() {
  const { session, failed } = useSession();
  const [mode, setMode] = useState<Mode>("login");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [code, setCode] = useState("");
  const [show, setShow] = useState(false);
  const [remove, setRemove] = useState(false);
  const [copied, setCopied] = useState(false);
  const user = session?.user;

  useEffect(() => {
    const clear = () => { setCode(""); setRemove(false); setShow(false); };
    const otherTab = (e: StorageEvent) => { if (e.key === "timley:account-changed") clear(); };
    window.addEventListener("storage", otherTab);
    window.addEventListener("pagehide", clear);
    return () => {
      window.removeEventListener("storage", otherTab);
      window.removeEventListener("pagehide", clear);
    };
  }, []);

  function switchMode(next: Mode) {
    setMode(next);
    setShow(false);
    setNotice("");
  }

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await task();
    } catch (e) {
      setNotice(e instanceof DOMException ? "Sign-in didn’t finish. Try again or use your username."
        : e instanceof TypeError ? "Couldn’t connect. Check your connection and try again."
        : e instanceof Error ? e.message : "Please try again.");
    } finally { setBusy(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void run(async () => {
      const result = await requestAccount(mode, {
        username: fields.get("username"), password: fields.get("password"), recovery: fields.get("recovery"),
        preferences: mode === "register" ? dailyFilters() : undefined,
      });
      if (result.code) {
        setCode(result.code.match(/.{4}/g).join("-"));
        setCopied(false);
      }
      const current = await requestAccount("read");
      if (!current.user) throw new Error("Enable cookies for Timley, then log in again.");
      switchMode("login");
      refreshAccount(current);
    });
  }

  function leave(action: "logout" | "delete") {
    void run(async () => {
      await requestAccount(action, { id: user?.id });
      setRemove(false);
      setCode("");
      switchMode("login");
      setNotice(action === "delete" ? "Account deleted. Your local saves are still here." : "You’re logged out.");
      refreshAccount({ user: null, version: 0, library: null });
    });
  }

  return <section className={"account-card" + (user ? " member-card" : "")}>
    <div className="account-icon"><Icon name={user ? "user" : "lock"} size={24} /></div>
    {code && <section className="recovery-code">
      <h2>Save your recovery code</h2>
      <p>This is the only way to reset your password. Save it in your password manager before leaving.</p>
      <code>{code}</code>
      <button onClick={async () => {
        try { await navigator.clipboard.writeText(code); setCopied(true); }
        catch { setNotice("Select the code above and copy it manually."); }
      }}>{copied ? "Copied" : "Copy code"}</button>
      <button onClick={() => setCode("")}>I saved it</button>
    </section>}
    {notice && <p className="account-feedback" role="status">{notice}</p>}
    {failed ? <>
      <h1>Can’t check your account</h1>
      <button className="member-primary" onClick={() => refreshAccount()}>Try again</button>
    </> : !session ? <p role="status">Checking your session…</p> : user ? <>
      <h1>{user.username ? "@" + user.username : "Your passkey account"}</h1>
      <p>Your daily picks filters sync automatically.</p>
      <div className="account-jumps">
        <a href="/today">For you <Icon name="arrow" /></a>
        <a href="/saved">My jobs <Icon name="arrow" /></a>
        <a href="/inbox">Inbox <Icon name="arrow" /></a>
      </div>
      <CloudLibrary key={user.id} session={session} />
      <div className="member-options">
        <button disabled={busy} onClick={() => leave("logout")}>Log out</button>
        <button className="danger" disabled={busy} onClick={() => setRemove(true)}>Delete account</button>
      </div>
      {remove && <div className="account-confirm">
        <p>Delete your account, backup and daily filters on all devices? This is permanent. Your browser’s saves stay here.</p>
        <button disabled={busy} onClick={() => setRemove(false)}>Cancel</button>
        <button className="danger" disabled={busy} onClick={() => leave("delete")}>Yes, delete account</button>
      </div>}
    </> : <>
      <h1>{mode === "login" ? "Welcome back" : mode === "register" ? "Create your account" : "Reset your password"}</h1>
      <p>{mode === "recover" ? "Use the recovery code you saved when you signed up. You’ll get a new code and other sessions will end." :
        "Sync your daily picks and back up saved jobs and searches."}</p>
      <form key={mode} method="post" onSubmit={submit}>
        <fieldset disabled={busy}>
          <label>Username
            <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
              placeholder="Your username" minLength={3} maxLength={30} required pattern="[a-zA-Z][a-zA-Z0-9_]{2,29}"
              title="Start with a letter. Use 3 to 30 letters, numbers or underscores." />
          </label>
          {mode === "register" && <small>Start with a letter. Use 3 to 30 letters, numbers or underscores.</small>}
          {mode === "recover" && <label>Recovery code<input name="recovery" autoComplete="off" spellCheck={false} required maxLength={64} /></label>}
          <label>{mode === "recover" ? "New password" : "Password"}
            <span className="secret-field">
              <input name="password" autoComplete={mode === "login" ? "current-password" : "new-password"}
                type={show ? "text" : "password"} minLength={12} maxLength={128} required
                placeholder={mode === "login" ? "Your password" : "At least 12 characters"} />
              <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
            </span>
          </label>
          {mode === "login" && <button className="forgot" type="button" onClick={() => switchMode("recover")}>Forgot password?</button>}
          {mode === "register" && <small>You’ll get a recovery code instead of an email. Save it to reset your password.</small>}
          <button className="member-primary" type="submit">{busy ? "Please wait…" : labels[mode]} <Icon name="arrow" /></button>
        </fieldset>
      </form>
      {mode !== "recover" && <button className="passkey-action" disabled={busy} onClick={() => void run(async () => {
        await authenticate(mode, dailyFilters());
        refreshAccount();
      })}><Icon name="key" />{mode === "register" ? "Create with a passkey" : "Log in with a passkey"}</button>}
      <div className="switch-account">
        {mode === "login" ? "New to Timley? " : ""}
        <button disabled={busy} onClick={() => switchMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "Create account" : "Back to log in"}
        </button>
      </div>
      <a className="browse-guest" href="/jobs">Continue as a guest</a>
    </>}
  </section>;
}
