/* global chrome */
import { applicationFields, reviewApplication } from "./fields.js";
import { PROFILE_KEY, groups, parseProfile, withFullName } from "./profile.js";

const byId = id => document.getElementById(id);
const status = byId("status");
const fields = byId("fields");
const fill = byId("fill");
const focus = byId("focus");
const review = byId("review");
const confirm = byId("confirm");

function blocked() {
  byId("matches").hidden = fill.hidden = review.hidden = confirm.hidden = focus.hidden = true;
  status.textContent = "The form changed or access was blocked. Check the page and reopen Timley Autofill.";
}

async function start() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith("https://") || new URL(tab.url).origin === "https://timley.dev") {
    status.textContent = "Open an employer’s HTTPS application page, then click Timley Autofill.";
    return;
  }
  const site = new URL(tab.url);
  byId("site").textContent = site.origin;

  // Hand off a draft in a URL fragment. Never forward a query or a hash.
  const draft = new URLSearchParams({ add: (tab.title || "").slice(0, 180) });
  if (!site.username && !site.password && /^\/(?:[\w-]+\/)?jobs?\/[\w-]+\/?$/i.test(site.pathname)) {
    draft.set("link", site.origin + site.pathname);
  }
  byId("track").href = "https://timley.dev/saved#" + draft;
  byId("track").hidden = false;

  const [source] = await chrome.tabs.query({ url: "https://timley.dev/*", currentWindow: true });
  if (!source) {
    status.textContent = "Keep Timley open in another tab in this window to use your profile.";
    return;
  }
  const [saved] = await chrome.scripting.executeScript({
    target: { tabId: source.id },
    func: key => location.origin === "https://timley.dev" ? localStorage.getItem(key) : null,
    args: [PROFILE_KEY],
  });
  const profile = withFullName(parseProfile(saved?.result));
  if (!Object.keys(profile).length) {
    status.textContent = "Save your profile on Timley first, then return to this application.";
    return;
  }
  const [scan] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: applicationFields });
  if (!scan?.documentId) return blocked();
  const target = { tabId: tab.id, documentIds: [scan.documentId] };
  async function check(mode) {
    const [result] = await chrome.scripting.executeScript({ target, func: reviewApplication, args: [mode, tab.url] });
    return result?.result;
  }
  async function guide() {
    const state = await check("scan");
    if (state === "missing") {
      status.textContent += " An answer is still needed.";
      focus.textContent = "Go to next answer";
    } else if (state === "ready") {
      status.textContent += " Check all answers and attachments before submitting.";
      focus.textContent = "Review on employer page";
      review.hidden = false;
    } else {
      status.textContent += " Review and submit on the employer’s page.";
      return;
    }
    focus.hidden = false;
    focus.onclick = async () => {
      try { await check("focus"); window.close(); } catch { blocked(); }
    };
    review.onclick = async () => {
      try {
        if (await check("review") !== "ready") return blocked();
        byId("destination").textContent = (tab.title || "Current application") + " · " + site.origin;
        focus.hidden = review.hidden = true;
        confirm.hidden = false;
      } catch { blocked(); }
    };
    byId("cancel").onclick = () => { confirm.hidden = true; review.hidden = focus.hidden = false; };
    byId("submit").onclick = async () => {
      byId("submit").disabled = true;
      confirm.hidden = true;
      try {
        const result = await check("submit");
        status.textContent = result === "requested"
          ? "Submission requested. Check the employer’s confirmation before marking this job applied."
          : "The form changed. Review it again and submit on the employer’s page.";
      } catch {
        status.textContent = "Check the employer page for confirmation before trying again.";
      }
    };
  }
  const names = Object.fromEntries(groups.flatMap(group => group.fields));
  names.full = "Full name";
  const keys = scan.result.filter(key => profile[key]);
  if (!keys.length) {
    status.textContent = "No empty fields matched.";
    await guide();
    return;
  }
  for (const key of keys) {
    const label = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = true;
    box.value = key;
    const title = document.createElement("span");
    title.textContent = names[key];
    const value = document.createElement("small");
    value.textContent = profile[key];
    title.append(value);
    label.append(box, title);
    fields.append(label);
  }
  status.textContent = "Only fill sites you trust. The employer can read selected details immediately.";
  byId("matches").hidden = fill.hidden = false;
  const selected = () => [...fields.querySelectorAll(":checked")];
  fields.onchange = () => {
    fill.disabled = !selected().length;
    byId("toggle").textContent = selected().length === keys.length ? "Clear all" : "Select all";
  };
  byId("toggle").onclick = () => {
    const all = selected().length === keys.length;
    for (const box of fields.querySelectorAll("input")) box.checked = !all;
    fields.onchange();
  };
  fill.onclick = async () => {
    fill.disabled = true;
    const values = Object.fromEntries(selected().map(input => [input.value, profile[input.value]]));
    byId("matches").hidden = fill.hidden = true;
    try {
      const [result] = await chrome.scripting.executeScript({ target, func: applicationFields, args: [values] });
      status.textContent = "Filled " + result.result.length + " of " + Object.keys(values).length + " fields.";
      fields.replaceChildren();
      await guide();
    } catch { blocked(); }
  };
}
start().catch(blocked);
