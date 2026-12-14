/* global chrome */
import { applicationFields } from "./fields.js";
import { PROFILE_KEY, groups, parseProfile, withFullName } from "./profile.js";

const status = document.querySelector("#status");
const fields = document.querySelector("#fields");
const fill = document.querySelector("#fill");

async function review() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url?.startsWith("https://") || new URL(tab.url).origin === "https://timley.dev") {
    status.textContent = "Open an employer's HTTPS application page, then click Timley Autofill.";
    return;
  }
  document.querySelector("#site").textContent = new URL(tab.url).origin;
  const [source] = await chrome.tabs.query({ url: "https://timley.dev/*", currentWindow: true });
  if (!source) {
    status.textContent = "Keep Timley open in another tab in this window so we can read your saved profile.";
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
  const names = Object.fromEntries(groups.flatMap(group => group.fields));
  names.full = "Full name";
  const keys = scan.result.filter(key => profile[key]);
  if (!keys.length) {
    status.textContent = "No empty fields matched. Open the application form or copy individual details from your profile.";
    return;
  }
  for (const key of keys) {
    const label = document.createElement("label");
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = true;
    check.value = key;
    const title = document.createElement("span");
    title.textContent = names[key];
    const value = document.createElement("small");
    value.textContent = profile[key];
    title.append(value);
    label.append(check, title);
    fields.append(label);
  }
  status.textContent = "Only fill sites you trust. This page can read the selected details immediately. You review and submit.";
  fill.hidden = false;
  fields.onchange = () => { fill.disabled = !fields.querySelector(":checked"); };
  fill.onclick = async () => {
    fill.disabled = true;
    const values = Object.fromEntries([...fields.querySelectorAll(":checked")].map(input => [input.value, profile[input.value]]));
    try {
      const [result] = await chrome.scripting.executeScript({
        target: { tabId: tab.id, documentIds: [scan.documentId] },
        func: applicationFields, args: [values],
      });
      const count = result.result.length;
      status.textContent = `Filled ${count} of ${Object.keys(values).length} fields. Check the form and finish any remaining questions before submitting.`;
    } catch {
      status.textContent = "The form changed or access was blocked. Check the page and reopen Timley Autofill.";
    }
    fields.replaceChildren();
    fill.hidden = true;
  };
}

review().catch(() => {
  status.textContent = "Could not read this page. Refresh both tabs or copy individual details from your profile.";
});
