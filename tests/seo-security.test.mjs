import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

async function moduleUrl(path, replacements = {}) {
  let source = stripTypeScriptTypes(await readFile(new URL(path, import.meta.url), "utf8"));
  for (const [specifier, url] of Object.entries(replacements)) {
    source = source.replaceAll(`from "${specifier}";`, `from "${url}";`);
  }
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}

const siteUrl = await moduleUrl("../lib/site.ts");
const structuredData = await import(await moduleUrl("../lib/seo/structured-data.ts", { "@/lib/site": siteUrl }));
const guards = await import(await moduleUrl("../lib/http/request-guards.ts"));

async function loadPublicConfig(env) {
  const previous = {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  };
  const assign = (name, value) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  };
  assign("NEXT_PUBLIC_SUPABASE_URL", env.url);
  assign("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", env.key);
  try {
    return await import(`${await moduleUrl("../lib/supabase/public-config.ts")}#${Math.random()}`);
  } finally {
    assign("NEXT_PUBLIC_SUPABASE_URL", previous.url);
    assign("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", previous.key);
  }
}

const baseJob = {
  id: "job_0123456789abcdef",
  company: "Notion",
  companyDomain: "notion.so",
  title: "Software Engineer Intern",
  location: "San Francisco, CA",
  roleLevel: "Internship",
  workplace: "On-site",
  summary: "Build collaborative product features with the editor team.",
  requirements: ["Pursuing a BS in Computer Science"],
  compensation: "$50–$60/hr",
  postedAt: "2026-09-20",
  firstSeenAt: "2026-09-20T12:00:00.000Z",
};

test("JSON-LD serialization cannot close its script element", () => {
  const serialized = structuredData.serializeJsonLd({
    title: "</script><script>alert(1)</script> & <!-- \u2028",
  });
  assert.doesNotMatch(serialized, /<|>|&|\u2028/);
  assert.equal(
    JSON.parse(serialized).title,
    "</script><script>alert(1)</script> & <!-- \u2028",
  );
});

test("site structured data names the site and its search entry point", () => {
  const data = structuredData.siteJsonLd();
  const website = data["@graph"].find((node) => node["@type"] === "WebSite");
  const organization = data["@graph"].find((node) => node["@type"] === "Organization");
  assert.equal(website.url, "https://timley.dev");
  assert.equal(website.potentialAction.target.urlTemplate, "https://timley.dev/jobs?q={search_term_string}");
  assert.equal(organization.logo.url, "https://timley.dev/icon-512.png");
});

test("breadcrumbs use absolute URLs in order", () => {
  const data = structuredData.breadcrumbJsonLd([
    { name: "Timley", path: "/" },
    { name: "Jobs", path: "/jobs" },
  ]);
  assert.deepEqual(
    data.itemListElement.map((item) => [item.position, item.item]),
    [[1, "https://timley.dev/"], [2, "https://timley.dev/jobs"]],
  );
});

test("only unambiguous US locations become structured job locations", () => {
  const regions = (location) => structuredData.parseUsJobLocations(location).places
    .map((place) => [place.address.addressLocality ?? null, place.address.addressRegion ?? null]);

  assert.deepEqual(regions("San Jose, CA"), [["San Jose", "CA"]]);
  assert.deepEqual(regions("Seattle, WA +8"), [["Seattle", "WA"]]);
  assert.deepEqual(regions("Fremont, California, United States"), [["Fremont", "CA"]]);
  assert.deepEqual(regions("Austin, TX; New York"), [["Austin", "TX"], [null, "NY"]]);
  assert.deepEqual(regions("United States"), [[null, null]]);
  assert.deepEqual(regions("LA"), [], "a bare two-letter code is usually a city, not a state");
  assert.deepEqual(regions("Washington"), [], "a bare Washington may mean DC");
  assert.deepEqual(regions("London, England, New York, New York"), []);
  assert.deepEqual(regions("Toronto, ON"), []);
  assert.equal(structuredData.parseUsJobLocations("Remote in USA").remoteUs, true);
  assert.equal(structuredData.parseUsJobLocations("USA - Remote").remoteUs, true);
  assert.equal(structuredData.parseUsJobLocations("Remote").remoteUs, true);
});

test("salary parsing accepts clean USD ranges and rejects everything else", () => {
  assert.deepEqual(structuredData.parseUsdSalary("$26–$34/hr").value, {
    "@type": "QuantitativeValue", minValue: 26, maxValue: 34, unitText: "HOUR",
  });
  assert.deepEqual(structuredData.parseUsdSalary("$150k/yr").value, {
    "@type": "QuantitativeValue", value: 150_000, unitText: "YEAR",
  });
  assert.deepEqual(structuredData.parseUsdSalary("$120k-$150k/yr").value, {
    "@type": "QuantitativeValue", minValue: 120_000, maxValue: 150_000, unitText: "YEAR",
  });
  for (const value of [undefined, "Competitive", "€50/hr", "$60", "$90-$60/hr", "$0/hr"]) {
    assert.equal(structuredData.parseUsdSalary(value), null, String(value));
  }
});

test("JobPosting markup requires a verified description and a real location", () => {
  const posting = structuredData.jobPostingJsonLd(baseJob);
  assert.equal(posting["@type"], "JobPosting");
  assert.equal(posting.employmentType, "INTERN");
  assert.equal(posting.directApply, false);
  assert.equal(posting.datePosted, "2026-09-20");
  assert.equal(posting.hiringOrganization.sameAs, "https://notion.so");
  assert.equal(posting.jobLocation[0].address.addressLocality, "San Francisco");
  assert.equal(posting.baseSalary.value.maxValue, 60);
  assert.match(posting.description, /<li>Pursuing a BS in Computer Science<\/li>/);
  assert.equal(posting.url, "https://timley.dev/jobs/job_0123456789abcdef");

  const escaped = structuredData.jobPostingJsonLd({ ...baseJob, summary: "<b>Build</b> & ship" });
  assert.match(escaped.description, /&lt;b&gt;Build&lt;\/b&gt; &amp; ship/);

  const remote = structuredData.jobPostingJsonLd({ ...baseJob, location: "Remote in USA", workplace: "Remote" });
  assert.equal(remote.jobLocationType, "TELECOMMUTE");
  assert.equal(remote.applicantLocationRequirements.name, "US");
  assert.equal(remote.jobLocation, undefined);

  assert.equal(structuredData.jobPostingJsonLd({ ...baseJob, summary: undefined }), null);
  assert.equal(structuredData.jobPostingJsonLd({ ...baseJob, summary: "   " }), null);
  assert.equal(structuredData.jobPostingJsonLd({ ...baseJob, location: "Toronto, ON" }), null);
  assert.equal(
    structuredData.jobPostingJsonLd({ ...baseJob, location: "Remote in USA", workplace: "On-site" }),
    null,
    "an on-site role with only a remote label has no trustworthy location",
  );
});

test("state-changing API guards reject cross-site and non-JSON requests", () => {
  const request = (headers) => new Request("https://timley.dev/api/saved/refresh", { method: "POST", headers });
  assert.equal(guards.isCrossSiteRequest(request({ origin: "https://timley.dev" })), false);
  assert.equal(guards.isCrossSiteRequest(request({})), false);
  assert.equal(guards.isCrossSiteRequest(request({ origin: "https://evil.example" })), true);
  assert.equal(guards.isCrossSiteRequest(request({ "sec-fetch-site": "cross-site" })), true);
  assert.equal(guards.isCrossSiteRequest(request({ "sec-fetch-site": "same-origin" })), false);

  assert.equal(guards.hasJsonContentType(request({ "content-type": "application/json" })), true);
  assert.equal(guards.hasJsonContentType(request({ "content-type": "Application/JSON; charset=utf-8" })), true);
  assert.equal(guards.hasJsonContentType(request({ "content-type": "text/plain" })), false);
  assert.equal(guards.hasJsonContentType(request({ "content-type": "application/x-www-form-urlencoded" })), false);
  assert.equal(guards.hasJsonContentType(request({})), false);
});

test("the public Supabase reader refuses privileged keys and unsafe URLs", async () => {
  const jwt = (claims) => [
    Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"),
    Buffer.from(JSON.stringify(claims)).toString("base64url"),
    "signature",
  ].join(".");
  const defaults = await loadPublicConfig({});
  assert.match(defaults.SUPABASE_PUBLISHABLE_KEY, /^sb_publishable_/);
  assert.equal(defaults.SUPABASE_URL, "https://ogkocdharscqzdrnlpnq.supabase.co");

  const custom = await loadPublicConfig({ url: "https://example.supabase.co/", key: "sb_publishable_custom" });
  assert.equal(custom.SUPABASE_URL, "https://example.supabase.co");
  assert.equal(custom.SUPABASE_PUBLISHABLE_KEY, "sb_publishable_custom");

  const anon = jwt({ role: "anon" });
  assert.equal((await loadPublicConfig({ key: anon })).SUPABASE_PUBLISHABLE_KEY, anon);

  for (const key of ["sb_secret_do_not_use", jwt({ role: "service_role" }), "not-a-key"]) {
    assert.equal((await loadPublicConfig({ key })).SUPABASE_PUBLISHABLE_KEY, defaults.SUPABASE_PUBLISHABLE_KEY);
  }
  for (const url of ["http://example.supabase.co", "https://user:pass@example.supabase.co", "not a url"]) {
    assert.equal((await loadPublicConfig({ url })).SUPABASE_URL, defaults.SUPABASE_URL);
  }
});

test("share links carry UTM tags on an absolute timley.dev URL", async () => {
  const site = await import(siteUrl);
  assert.equal(
    site.shareUrl("/jobs/job_0123456789abcdef", "job"),
    "https://timley.dev/jobs/job_0123456789abcdef?utm_source=share&utm_medium=link&utm_campaign=job",
  );
  assert.equal(
    site.shareUrl("/internships/notion", "company"),
    "https://timley.dev/internships/notion?utm_source=share&utm_medium=link&utm_campaign=company",
  );
  // Keeps an already-encoded path as it is.
  assert.ok(site.shareUrl("/internships/a%20b", "company").startsWith("https://timley.dev/internships/a%20b?"));
});

test("analytics loads only from this origin, which the page CSP already allows", async () => {
  const layout = await readFile(new URL("../app/layout.tsx", import.meta.url), "utf8");
  assert.match(layout, /<SiteAnalytics \/>/, "root layout should render the analytics component");
  const component = await readFile(new URL("../app/components/SiteAnalytics.tsx", import.meta.url), "utf8");
  assert.match(component, /^"use client";/, "analytics must stay a client component (no server-rendered inline script)");
  assert.match(component, /from "@vercel\/analytics\/react"/);

  const bundle = await readFile(new URL("../node_modules/@vercel/analytics/dist/react/index.mjs", import.meta.url), "utf8");
  assert.ok(bundle.includes('"/_vercel/insights/script.js"'), "production script should be same-origin");

  const csp = await import(await moduleUrl("../lib/http/content-security-policy.ts"));
  const policy = csp.pageContentSecurityPolicy("dGVzdG5vbmNldGVzdG5vbmNl");
  assert.match(policy, /script-src 'self'/);
  assert.match(policy, /connect-src 'self'/);
});

test("autofill accepts only short profile strings and never exports saved notes", async () => {
  const { parseProfile, withFullName } = await import("../extension/profile.js");
  const profile = parseProfile(JSON.stringify({
    first: " Ren ", last: "Lee", note: "Private", status: "applied",
    email: {}, school: "a".repeat(400), phone: null, github: "  ", full: "override",
  }));
  assert.deepEqual(profile, { first: "Ren", last: "Lee", school: "a".repeat(300) });
  assert.equal(withFullName(profile).full, "Ren Lee");
  assert.equal(withFullName({ first: "Ren" }).full, undefined);
  for (const raw of ["", null, "null", "[]", "bad"]) assert.deepEqual(parseProfile(raw), {});
});

test("the downloadable extension contains the reviewed scripts and has no background or broad browsing permissions", async () => {
  const { unzipSync } = await import("fflate");
  const files = unzipSync(await readFile(new URL("../public/timley-autofill.zip", import.meta.url)));
  assert.deepEqual(Object.keys(files).sort(), ["favicon.png", "fields.js", "manifest.json", "popup.css", "popup.html", "popup.js", "profile.js"]);
  for (const [name, bytes] of Object.entries(files)) {
    if (name === "favicon.png") continue;
    assert.deepEqual(Buffer.from(bytes), await readFile(new URL("../extension/" + name, import.meta.url)));
  }
  const manifest = JSON.parse(Buffer.from(files["manifest.json"]).toString());
  assert.deepEqual(manifest.permissions, ["activeTab", "scripting"]);
  assert.deepEqual(manifest.host_permissions, ["https://timley.dev/*"]);
  assert.equal(manifest.background, undefined);
  assert.equal(manifest.content_scripts, undefined);
});

test("extension scans without values, respects edits and opt-outs, and skips sensitive fields", async () => {
  const { applicationFields } = await import("../extension/fields.js");
  const { runInNewContext } = await import("node:vm");
  class Input {
    type = "text";
    events = [];
    constructor(name, label = "", overrides = {}) {
      this.name = name;
      this.label = label;
      this.value = "";
      Object.assign(this, overrides);
    }
    get value() { return this.current; }
    set value(next) { this.current = next; }
    getAttribute(name) { return name === "aria-label" ? this.label : ""; }
    getBoundingClientRect() { return { width: 100, height: 30, right: 120, bottom: 50 }; }
    getClientRects() { return [this.getBoundingClientRect()]; }
    matches() { return false; }
    closest() { return null; }
    checkVisibility() { return true; }
    dispatchEvent(event) { this.events.push(event.type); }
  }
  const fields = [
    new Input("first_name"), new Input("lastName"), new Input("q1", "LinkedIn Profile URL"),
    new Input("email", "Email address", { type: "email" }), new Input("phone", "Phone", { value: "existing" }),
    new Input("name", "Emergency contact name"), new Input("school", "", { checkVisibility: () => false }),
    new Input("country", "Do you need sponsorship?"), new Input("city", "", { type: "password" }),
    new Input("year", "", { type: "checkbox" }), new Input("major", "", { matches: () => true }),
  ];
  const scan = runInNewContext(`(${applicationFields})`, {
    document: { querySelectorAll: () => fields, getElementById: () => null },
    HTMLInputElement: Input, window: { scrollY: 0 }, Event,
  });
  assert.deepEqual([...scan()], ["first", "last", "linkedin", "email"]);
  assert.ok(fields.every(field => field.events.length === 0));
  fields[0].value = "user edit";
  const filled = scan({ first: "Ren", last: "Bell", linkedin: "https://example.org/ren", phone: "555" });
  assert.deepEqual([...filled], ["last", "linkedin"]);
  assert.equal(fields[0].value, "user edit");
  assert.deepEqual(fields[1].events, ["input", "change"]);
  assert.equal(fields[3].value, "");
  assert.equal(fields[4].value, "existing");
  assert.ok(fields.slice(5).every(field => !field.value));
});

test("daily preferences only store supported filters and exclude private applicant data", async () => {
  const { preferences } = await import(await moduleUrl("../supabase/functions/matches/preferences.ts"));
  const { matchQuery, dailyPicks } = await import(await moduleUrl("../lib/daily-picks.ts"));
  const input = { field: "data", role: "internship", location: "Austin", keyword: "Risk", remote: true };
  assert.deepEqual(preferences({ ...input, note: "private", email: "private" }), input);
  for (const extra of [{ field: "constructor" }, { field: "marketing" }, { location: "a".repeat(100) }, { remote: "yes" }]) {
    assert.equal(preferences({ ...input, ...extra }), null);
  }
  assert.equal(matchQuery(input), "level=internship&major=computer-science&niche=data-ml&q=Risk&location=Austin&remote=true");
  const jobs = ["Acme", "ACME", "Jones", "Third", "Fourth", "Fifth"].map((company, i) => ({ id: "role" + i, company }));
  jobs[3].legacyIds = ["old"];
  const result = dailyPicks(jobs, new Set(["role4", "old"]));
  assert.deepEqual(result.map(job => job.id), ["role0", "role2", "role5", "role1"]);
  assert.equal(dailyPicks(jobs, new Set()).length, 5);
});

test("résumé paste fills only missing details and leaves existing answers untouched", async () => {
  const { fromResume } = await import(await moduleUrl("../lib/resume-import.ts"));
  const text = "Ren Lee\nren@example.org · (303) 555-0101\nlinkedin.com/in/ren-lee | github.com/renlee\nState University\nExpected Graduation: May 2028";
  assert.deepEqual(fromResume(text, { first: "Renee", school: "Local College" }), {
    last: "Lee", email: "ren@example.org", phone: "(303) 555-0101", linkedin: "https://linkedin.com/in/ren-lee",
    github: "https://github.com/renlee", year: "2028",
  });
  assert.deepEqual(fromResume("Software Engineer\nThis is unrelated text.\nexample.com/github.com/fake", {}), {});
});

test("the extension requires separate review and a known, unchanged, same-origin application", async () => {
  const { reviewApplication } = await import("../extension/fields.js");
  const { runInNewContext } = await import("node:vm");
  const url = "https://employer.example.org/apply";
  let clicks = 0;
  const events = {};
  const form = {
    action: url, method: "post", elements: [], querySelectorAll: () => [],
    querySelector: selector => selector.includes("type=email") ? {} : null,
    addEventListener: (name, listener) => { events[name] = listener; },
  };
  const button = { type: "submit", innerText: "Submit application", form, matches: () => false, closest: () => null,
    checkVisibility: () => true, getClientRects: () => [1], click: () => { clicks++; } };
  const window = {};
  const check = runInNewContext("(" + reviewApplication + ")", {
    window, location: new URL(url), URL,
    document: { querySelectorAll: () => [button], hasFocus: () => true },
  });
  assert.equal(check("scan", url), "manual");
  window.timleyFilledForm = form;
  assert.equal(check("scan", url), "ready");
  assert.equal(check("submit", url), "changed");
  assert.equal(check("review", url), "ready");
  events.input();
  assert.equal(check("submit", url), "changed");
  form.action = "https://other.example.org/";
  assert.equal(check("review", url), "manual");
  form.action = url;
  assert.equal(check("review", url), "ready");
  assert.equal(clicks, 0);
  assert.equal(check("submit", url), "requested");
  assert.equal(check("submit", url), "manual");
  assert.equal(clicks, 1);
});

test("daily account requests reject foreign origins and missing sessions before any backend call", async () => {
  const { POST } = await import(await moduleUrl("../app/api/matches/route.ts", {
    "@/lib/http/bounded-json": await moduleUrl("../lib/http/bounded-json.ts"),
    "@/lib/http/request-guards": await moduleUrl("../lib/http/request-guards.ts"),
    "@/lib/supabase/public-config": "data:text/javascript,export const SUPABASE_URL='invalid'%2C SUPABASE_PUBLISHABLE_KEY='test'",
    "@/supabase/functions/matches/preferences": await moduleUrl("../supabase/functions/matches/preferences.ts"),
  }));
  const origin = "https://timley.dev";
  const call = (action, source = origin) => POST(new Request(origin + "/api/matches", {
    method: "POST", headers: { Origin: source, "Content-Type": "application/json" },
    body: JSON.stringify({ action, preferences: { field: "all", role: "all", location: "", keyword: "", remote: false } }),
  }));
  assert.equal((await call("begin-login", "https://example.org")).status, 403);
  for (const action of ["save", "delete", "register", "login"]) {
    const res = await call(action);
    assert.equal(res.status, 401);
    assert.match(res.headers.get("cache-control"), /no-store/);
  }
  assert.deepEqual(await (await call("read")).json(), { preferences: null });
});

const { compareResume, bulletTip, prepQuestions } = await import(await moduleUrl("../lib/resume-match.ts"));

test("résumé comparisons recognize whole terms and aliases and show verifiable examples", () => {
  const line = "Built an AWS dashboard using React.js for 75 students.";
  const result = compareResume(
    "Amazon Web Services and ReactJS. Java, SQL, C++, C#, .NET and Git.",
    "Skills: AWS, JavaScript, NoSQL, GitHub, C++ and dotnet\n• " + line,
  );
  assert.deepEqual(result.matched.map(s => s.name), ["C++", ".NET", "React", "AWS"]);
  assert.deepEqual(result.missing.map(s => s.name), ["Java", "C#", "SQL", "Git"]);
  assert.equal(result.matched.at(-1).evidence, line);
  assert.equal(result.matched.at(-1).posting, "Amazon Web Services and ReactJS.");
  assert.equal(result.highlights.length, 1);
  assert.equal(result.highlights[0].text, line);
  assert.match(bulletTip(line), /action and a measure/);
  assert.match(bulletTip("Built a dashboard"), /who benefited/);
  assert.match(bulletTip("Dashboard"), /action verb/);
});

test("custom skills are literal, bounded and deduplicated, and interview practice has a fallback", () => {
  const result = compareResume("Event sourcing, k8s, C++", "Managed event sourcing projects",
    "Event sourcing, EVENT SOURCING, K8s, .*, extra");
  assert.deepEqual(result.matched.map(s => s.name), ["Event sourcing"]);
  assert.deepEqual(result.missing.map(s => s.name), ["C++", "Kubernetes"]);
  assert.match(prepQuestions(result)[0], /Event sourcing/);
  assert.match(prepQuestions(result)[1], /C\+\+/);
  const extras = Array.from({ length: 15 }, (_, i) => "custom" + i).join(",");
  assert.equal(compareResume(extras, "", extras).missing.length, 12);
  const empty = compareResume("General duties", "Example experience");
  assert.deepEqual(empty, { matched: [], missing: [], highlights: [] });
  assert.match(prepQuestions(empty)[0], /Which project/);
});

test("price research only forwards one validated answer and fails closed if the counter is unavailable", async t => {
  const { POST } = await import(await moduleUrl("../app/api/prep-feedback/route.ts", {
    "@/lib/http/bounded-json": await moduleUrl("../lib/http/bounded-json.ts"),
    "@/lib/http/request-guards": await moduleUrl("../lib/http/request-guards.ts"),
    "@/lib/supabase/public-config": "data:text/javascript,export const SUPABASE_URL='https://test.invalid'%2C SUPABASE_PUBLISHABLE_KEY='test'",
  }));
  const origin = "https://timley.dev";
  const call = (body, source = origin, type = "application/json") => POST(new Request(origin + "/api/prep-feedback", {
    method: "POST", headers: { Origin: source, "Content-Type": type, Cookie: "session=not-for-the-survey" },
    body: JSON.stringify(body),
  }));
  const send = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  assert.equal((await call({ answer: "yes" }, "https://test.invalid")).status, 403);
  assert.equal((await call({ answer: "yes" }, "")).status, 403);
  assert.equal((await call({ answer: "yes" }, origin, "text/plain")).status, 415);
  for (const invalid of [{ answer: "yes", text: "private" }, null, {}, { answer: "x".repeat(65) }, { answer: 1 }]) {
    assert.equal((await call(invalid)).status, 400);
  }
  assert.equal(send.mock.callCount(), 0);
  for (const answer of ["yes", "maybe", "no"]) {
    const response = await call({ answer });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const [url, init] = send.mock.calls.at(-1).arguments;
    assert.equal(url, "https://test.invalid/rest/v1/rpc/prep_price_vote");
    assert.deepEqual(JSON.parse(init.body), { answer });
    assert.equal(new Headers(init.headers).has("cookie"), false);
  }
  send.mock.mockImplementation(async () => new Response(null, { status: 429 }));
  assert.equal((await call({ answer: "yes" })).status, 503);
});

test("a contact link, address or hyphenated alias is not résumé evidence", () => {
  const compare = cv => compareResume("GitHub, Python, SQL, quality assurance and SEO", cv);
  const result = compare("github.com/python/student · https://example.org/sql · seo@example.org · private-qa");
  assert.deepEqual(result.matched, []);
  assert.equal(compare("Built a QA process for classroom hardware").matched[0].name, "Quality assurance");
});
