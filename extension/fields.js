// chrome.scripting serializes this function. Keep it self-contained. A scan
// gets no profile data and returns only known field keys, never form values.
// A fill rechecks eligibility against the same document after user review.
export function applicationFields(values = null) {
  const aliases = {
    first: ["first name", "firstname", "given name", "givenname", "legal first name"],
    last: ["last name", "lastname", "family name", "familyname", "surname", "legal last name"],
    full: ["full name", "fullname", "name", "legal name", "your name", "applicant name", "name full"],
    email: ["email", "e mail", "email address", "e mail address", "emailaddress", "personal email"],
    phone: ["phone", "tel", "phone number", "phonenumber", "mobile", "mobile number", "mobile phone", "telephone"],
    city: ["city", "current city", "city of residence", "address level2"],
    state: ["state", "province", "state province", "state or province", "address level1"],
    country: ["country", "country of residence", "country name"],
    linkedin: ["linkedin", "linked in", "linkedin url", "linkedin profile", "linkedin profile url", "urls linkedin"],
    github: ["github", "git hub", "github url", "github profile", "github profile url", "urls github"],
    website: ["portfolio", "portfolio url", "website", "personal website", "website url", "portfolio website", "urls portfolio"],
    school: ["school", "school name", "university", "college", "college university", "school university", "university name", "current school"],
    degree: ["degree", "degree type", "degree level"],
    major: ["major", "field of study", "discipline", "area of study", "academic major"],
    year: ["graduation year", "year of graduation", "expected graduation year"],
  };
  const normalize = text => (text || "").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()
    .replace(/\blinked in\b/g, "linkedin").replace(/\bgit hub\b/g, "github")
    .replace(/\b(required|optional)\b/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const matched = [];
  for (const field of document.querySelectorAll("input, select")) {
    const bounds = field.getBoundingClientRect();
    if (bounds.width < 8 || bounds.height < 8 || bounds.right <= 0 || bounds.bottom + window.scrollY <= 0) continue;
    if (!["text", "tel", "email", "url", "select-one"].includes(field.type) ||
        field.matches(":disabled, [readonly], [aria-disabled=true], [aria-readonly=true], [role=combobox]") ||
        field.value || field.closest("[hidden], [inert], [aria-hidden=true]") ||
        !field.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) ||
        !field.getClientRects().length) continue;

    const visibleLabel = [...(field.labels || [])].map(label => {
      const copy = label.cloneNode(true);
      copy.querySelectorAll("select, input, textarea, [aria-hidden=true]").forEach(node => node.remove());
      return copy.textContent;
    }).join(" ");
    const labelledBy = (field.getAttribute("aria-labelledby") || "").split(/\s+/)
      .map(id => document.getElementById(id)?.innerText).join(" ").trim();
    const labels = [visibleLabel, labelledBy, field.getAttribute("aria-label")].map(normalize).filter(Boolean);
    const hints = [field.name, field.id, field.getAttribute("data-automation-id"), field.placeholder, field.autocomplete].map(normalize);
    const context = [...labels, ...hints, normalize(field.closest("fieldset")?.querySelector("legend")?.textContent)].join(" ");
    if (/reference|referee|emergency|referral|recruiter|manager|supervisor|parent|guardian|signature|consent|password|username|authorization|sponsor|captcha|citizenship|demographic|verification|billing|shipping/.test(context) ||
        field.form?.querySelector("input[type=password]")) continue;

    // Prefer a human-readable label over a generic framework ID or autocomplete hint.
    const candidates = labels.length ? labels : hints;
    const keys = Object.keys(aliases).filter(key => candidates.some(text => aliases[key].includes(text)));
    if (keys.length !== 1 || matched.includes(keys[0])) continue;
    const key = keys[0];
    if ((field.type === "email" && key !== "email") || (field.type === "tel" && key !== "phone")) continue;
    if (values) {
      let value = values[key];
      if (typeof value !== "string" || !value) continue;
      const select = field.type === "select-one";
      if (select) {
        const option = [...field.options].find(item => item.value && !item.matches(":disabled") &&
          [item.text, item.value].some(text => text.trim().toLowerCase() === value.toLowerCase()));
        if (!option) continue;
        value = option.value;
      } else if (field.maxLength >= 0 && value.length > field.maxLength) continue;
      const prototype = select ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value").set.call(field, value);
      field.dispatchEvent(new Event("input", { bubbles: true }));
      field.dispatchEvent(new Event("change", { bubbles: true }));
      if (field.value !== value) continue;
    }
    matched.push(key);
  }
  return matched;
}
