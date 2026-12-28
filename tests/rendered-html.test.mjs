import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";
import { brotliCompressSync, gzipSync } from "node:zlib";

async function render(pathname = "/", headers = {}, method = "GET", body) {
  const workerUrl = new URL(process.env.TIMLEY_TEST_ARTIFACT === "vercel" ? "../.vercel/output/functions/__server.func/index.mjs" : "../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${Math.random()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request(new URL(pathname, "http://localhost"), {
      method, body, headers: { accept: "text/html", host: "localhost", ...headers },
    }),
    {
      ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) },
    },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

const { jobDetailHref, returnPathFromFragment } = await import(`data:text/javascript;base64,${Buffer.from(
  stripTypeScriptTypes(await readFile(new URL("../lib/navigation/job-return-path.ts", import.meta.url), "utf8")),
).toString("base64")}`);

async function htmlFor(pathname) {
  const response = await render(pathname);
  assert.equal(response.status, 200, `${pathname} should render successfully`);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);
  return response.text();
}

test("RSS feed renders bounded current listings and respects shareable filters", async () => {
  const response = await render("/feed.xml?fresh=true&category=software");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /application\/rss\+xml/);
  const xml = await response.text();
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<rss version="2.0">/);
  assert.match(xml, /<channel>/);
  assert.match(xml, /<link>https:\/\/timley\.dev\/jobs\?major=computer-science&amp;niche=software-engineering&amp;fresh=true<\/link>/);
  assert.match(xml, /<item>/);
  assert.match(xml, /<guid isPermaLink="true">https:\/\/timley\.dev\/jobs\//);
  assert.ok((xml.match(/<item>/g) ?? []).length <= 60);
  assert.doesNotMatch(xml, /<script|&(?!(?:amp|lt|gt|quot|apos);|#\d+;)/i);
  const all = await render("/feed.xml");
  assert.equal(all.status, 200);
  const allXml = await all.text();
  assert.ok(allXml.includes("<item>"));
  // Newest first by first-seen time, so a capped feed never skips late-alphabet companies.
  const pubDates = [...allXml.matchAll(/<pubDate>([^<]+)<\/pubDate>/g)].map((match) => Date.parse(match[1]));
  assert.ok(pubDates.length > 1);
  assert.ok(pubDates.every((at, index) => index === 0 || at <= pubDates[index - 1]), "feed items are newest first");
  const home = await htmlFor("/");
  assert.match(home, /href="\/feed\.xml">RSS feed<\/a>/);
});

test("homepage renders guest job search and bespoke sharing metadata", async () => {
  const html = await htmlFor("/");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const homepageJobs = (html.match(/\/jobs\/job_[a-f0-9]+/g) ?? []).length;
  const homepageLogos = (html.match(/class="company-logo company-logo-row"/g) ?? []).length;
  const popularCompanyLogos = (html.match(/class="company-logo company-logo-rail"/g) ?? []).length;
  const popularCompanyDomains = [...html.matchAll(
    /class="company-logo company-logo-rail" aria-hidden="true" data-company-domain="([^"]+)"/g,
  )].map((match) => match[1]);

  assert.match(html, /Internships and new-grad jobs, newest first/);
  assert.match(html, /Search jobs/);
  assert.match(html, /<form(?=[^>]*class="home-search")(?=[^>]*action="\/jobs")(?=[^>]*method="get")(?=[^>]*role="search")[^>]*>/);
  assert.match(html, /<input(?=[^>]*name="q")(?=[^>]*type="search")(?=[^>]*placeholder="Job title or company")[^>]*>/);
  assert.match(html, /<input(?=[^>]*name="location")(?=[^>]*placeholder="City or state")[^>]*>/);
  assert.match(html, /Browse all jobs/);
  assert.match(html, /Newest listings/);
  assert.match(html, /<select aria-label="Filter newest listings"/);
  assert.match(html, /<option value="major=engineering">Engineering<\/option>/);
  assert.match(html, /aria-label="Preview jobs by field"/);
  assert.match(html, /href="\/jobs\?major=computer-science&amp;niche=data-ml"/);
  assert.match(html, /href="\/jobs\?major=engineering"/);
  const homeCards = (html.match(/class="job-card"/g) ?? []).length;
  assert.ok(homeCards > 0, "Newest listings renders cards");
  assert.match(html, /<h1 id="home-title">Internships &amp; new grad jobs<\/h1>/);
  assert.match(html, /href="\/jobs\?fresh=true">Last 24h/);
  assert.match(html, /href="\/jobs\?level=new-grad">New grad/);
  assert.equal((html.match(/class="preview-trigger"/g) ?? []).length, homeCards);
  assert.equal((html.match(/class="listing-place"/g) ?? []).length, homeCards);
  assert.doesNotMatch(html, /may be closed/, "with current postings available, Newest listings shows none 60+ days old");
  assert.match(html, /4,416/);
  assert.match(html, /https:\/\/timley\.dev\/og\.png/);
  assert.match(html, /<link rel="canonical" href="https:\/\/timley\.dev"\/>/);
  assert.match(html, /<meta property="og:url" content="https:\/\/timley\.dev"\/>/);
  assert.match(html, /<meta name="theme-color" content="#ffffff"\/>/);
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"\/>/);
  assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png" sizes="180x180"\/>/);
  const homeJsonLd = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1] ?? "null");
  assert.deepEqual(homeJsonLd?.["@graph"]?.map((node) => node["@type"]), ["WebSite", "Organization"]);
  assert.match(html, /href="\/how-it-works">How it works<\/a>/);
  assert.match(html, /Companies with recent postings/);
  assert.match(html, /<details><summary>More companies \((?:<!-- -->)?22(?:<!-- -->)?\)<\/summary>/);
  assert.doesNotMatch(html, /Companies students are watching/);
  assert.doesNotMatch(html, /TIMLEY INDEX \/ NEWEST FIRST|9\/9 sources healthy/);
  assert.doesNotMatch(html, /Modeled on public sources|Duplicates removed|Reference listings model/);
  assert.doesNotMatch(html, /href="\/sources"|class="source-code"|>via\s/);
  assert.doesNotMatch(html, /[–—]/, "the homepage should avoid long dash punctuation");
  assert.ok(homepageJobs > 0 && homepageJobs <= 6, "the homepage should render its newest jobs");
  assert.equal(homepageLogos, homepageJobs, "every homepage job should render its company logo");
  assert.equal(popularCompanyLogos, 30, "each company appears once");
  assert.equal(new Set(popularCompanyDomains).size, 30, "the directory has 30 distinct companies");
  assert.equal((html.match(/href="\/jobs\?company=/g) ?? []).length, 30);
  const directory = html.split('class="company-rail"')[1].split("</section>")[0];
  assert.equal((directory.split("<details>")[0].match(/<li>/g) ?? []).length, 8);
  assert.doesNotMatch(css, /company-logo-loop/);
  for (const color of ["#05704a", "#41720b", "#825900", "#9b460a", "#ae3037"]) {
    assert.match(css, new RegExp(`--recency-color:\\s*${color}`));
  }
  assert.match(html, /https:\/\/favicon\.vemetric\.com\//);
  assert.match(
    html,
    /<a(?=[^>]*class="brand")(?=[^>]*href="\/")(?=[^>]*aria-label="Timley home")[^>]*>Timley<\/a>/,
  );
  assert.doesNotMatch(html, /company-emoji|class="company-mark|tone-(?:lilac|mint|ink|sand|sky|rose)/);
  assert.doesNotMatch(html, /codex-preview|SkeletonPreview|react-loading-skeleton/i);
  assert.doesNotMatch(html, />\s*(?:Account|Tracker|Alerts)\s*</i);
});

test("jobs HTML contains one 36-job server page and stays below the payload ceiling", async (t) => {
  const html = await htmlFor("/jobs");
  const css = await readFile(new URL("../app/globals.css", import.meta.url), "utf8");
  const rawBytes = Buffer.byteLength(html);
  const gzipBytes = gzipSync(html).byteLength;
  const brotliBytes = brotliCompressSync(html).byteLength;
  const detailLinks = [...html.matchAll(/\/jobs\/(job_[a-f0-9]+)/g)].map((match) => match[1]);
  const uniqueDetailLinks = new Set(detailLinks);

  assert.equal(uniqueDetailLinks.size, 36, "only the first 36 job records should be serialized");
  assert.equal((html.match(/class="preview-trigger"[^>]*aria-haspopup="dialog"[^>]*aria-label="Quick view of /g) ?? []).length, 36);
  assert.doesNotMatch(html, /class="job-preview"/, "only construct preview details after a listing is chosen");
  assert.match(html, /Results load 36 at a time/);
  const companyGroupCount = (html.match(/class="company-job-group"/g) ?? []).length;
  assert.ok(companyGroupCount > 0 && companyGroupCount <= 36);
  // Every role is in the page; an employer's fourth and later roles start folded.
  for (const [, extra] of html.matchAll(/aria-expanded="false" aria-controls="company-group-[0-9]+-more">Show (?:<!-- -->)?(\d+)/g)) {
    assert.ok(Number(extra) > 0);
  }
  assert.match(html, /<button class="mobile-filter-toggle"[^>]*aria-expanded="false"[^>]*><span>Filters \((?:<!-- -->)?0(?:<!-- -->)?\)<\/span>/);
  const searchCss = await readFile(new URL("../app/jobs/search.css", import.meta.url), "utf8");
  assert.match(searchCss, /\.advanced-filters\.is-open\s*\{[^}]*display:\s*grid/s);
  assert.match(html, /id="job-filters"/);
  assert.ok(html.indexOf('name="location"') < html.indexOf('id="job-filters"'));
  assert.doesNotMatch(
    css + searchCss,
    /\.(?:mobile-filter-toggle|advanced-filters)[^{]*\{[^}]*position:\s*(?:fixed|sticky|absolute)/s,
    "filter controls must stay in normal document flow",
  );
  assert.doesNotMatch(html, /Employer posting dates stay separate from discovery dates|Old backfills never appear as new jobs|Newest first · No category boosts/);
  assert.match(html, /4,416(?:<!-- -->)? matching (?:<!-- -->)?jobs/);
  assert.match(html, /<span class="field-label">Major<\/span>/);
  assert.match(html, /<span class="field-label">Specialization<\/span>/);
  assert.match(html, />Computer Science<\/option>/);
  assert.match(html, />Engineering<\/option>/);
  assert.match(html, />Business<\/option>/);
  assert.doesNotMatch(html, /class="source-code"|>via\s|<span>Source<\/span>|All sources/);
  assert.equal(
    (html.match(/class="recency recency-(?:newest|fresh|recent|aging|old)"/g) ?? []).length,
    36,
    "every feed row should show a color-coded recency label",
  );
  assert.doesNotMatch(html, /recency-old" aria-label="[^"]* (?:today|yesterday)"/, "yesterday is not old");
  assert.match(html, /<time[^>]*>(?:Posted|Found by Timley) (?:just now|today|yesterday|[0-9]+ (?:minute|hour|day|month|year)s? ago)<\/time><\/strong>/);
  assert.doesNotMatch(html, /<time[^>]*>(?:Just now|[0-9]+ (?:minute|hour|day|month|year)s? ago)<\/time>/);
  assert.doesNotMatch(html, /[–—]/, "the jobs feed should avoid long dash punctuation");
  assert.match(html, /class="apply" href="https:\/\/[^"]+" target="_blank" rel="noopener noreferrer"/);
  assert.equal(
    (html.match(/class="company-logo company-logo-row"/g) ?? []).length,
    36,
    "every server-rendered feed row should include its company logo",
  );
  assert.match(html, /data-company-domain="(?:stripe\.com|figma\.com|notion\.so|linear\.app)"/);
  assert.doesNotMatch(html, /company-emoji|class="company-mark|tone-(?:lilac|mint|ink|sand|sky|rose)/);
  assert.doesNotMatch(html, /Sponsorship unknown|estimated salary/i);
  assert.match(html, /Listed as (?:no sponsorship|US citizens only)/, "community sponsorship limits show on cards");
  assert.match(html, /name="unrestricted" value="true"/, "the jobs page offers the sponsorship-limit filter");
  assert.doesNotMatch(html, /Compensation not listed/);
  assert.ok(brotliBytes < 150 * 1024, `Brotli payload is ${brotliBytes} bytes`);

  t.diagnostic(`jobs payload: ${rawBytes} B raw · ${gzipBytes} B gzip · ${brotliBytes} B Brotli`);
});

test("term searches survive navigation, sharing, removals and RSS links", async () => {
  const html = await htmlFor("/jobs?q=design&term=summer-2027");
  assert.match(html, /name="term"/);
  assert.match(html, /Summer 2027/);
  assert.match(html, /href="\/jobs\?q=design&amp;term=summer-2027&amp;level=internship"/);
  assert.match(html, /href="\/jobs\?q=design" aria-label="Remove summer 2027 filter"/);
  assert.match(html, /Save search/);
  assert.match(html, /Share search/);
  assert.match(html, /href="\/alerts\?search=1&amp;q=design&amp;term=summer-2027"/);
});

test("the New in 24 h toggle server-renders, keeps other filters, and badges new listings", async () => {
  const all = await htmlFor("/jobs?level=internship");
  assert.match(all, /<a class="fresh-toggle" href="\/jobs\?level=internship&amp;fresh=true"[^>]*>New in 24 h<\/a>/);

  const fresh = await htmlFor("/jobs?level=internship&fresh=true");
  assert.match(fresh, /Filtered jobs/);
  assert.match(fresh, /<a class="fresh-toggle selected" href="\/jobs\?level=internship"[^>]*aria-current="true"/);
  assert.match(fresh, /<input type="hidden" name="fresh" value="true"\/>/);
  assert.match(fresh, /aria-label="Remove New in 24 h filter"/);
  assert.doesNotMatch(fresh, /cursor=/);
  const cards = (fresh.match(/class="job-card job-line"/g) ?? []).length;
  const badges = (fresh.match(/class="new-dot"[^>]*><span class="sr-only">New, found in the last 24 hours/g) ?? []).length;
  assert.ok(cards > 0, "the demo feed has listings found in the last 24 hours");
  assert.equal(badges, cards, "every listing in the 24-hour view carries the new marker");
  assert.doesNotMatch(fresh, /may be closed/, "the 24-hour view leaves out postings 60+ days old");
});

test("cards with a posting date also say when Timley found the role, with a tooltip", async () => {
  const html = await htmlFor("/jobs");
  const found = html.match(/<span class="found-time" title="([^"]+)"><time dateTime="([^"]+)">Found (?:<!-- -->)?([^<]+)<\/time><\/span>/);
  assert.ok(found, "the demo feed has dated listings Timley found in the last 7 days");
  assert.match(found[1], /When Timley first saw this role/);
  assert.ok(Number.isFinite(Date.parse(found[2])));
  assert.match(found[3], /^(?:just now|\d+ (?:minute|hour|day)s? ago)$/);
  // Undated cards already lead with "Found by Timley", so they never get the second line.
  for (const card of html.split('class="job-card job-line"').slice(1).filter((card) => card.includes('class="found-time"'))) {
    assert.doesNotMatch(card, /class="recency[^"]*" aria-label="Found by Timley/);
  }
});

test("shareable filters server-render their active state without a cursor", async () => {
  const html = await htmlFor("/jobs?level=internship&q=software&major=computer-science&niche=software-engineering&remote=true");

  assert.match(html, /Filtered jobs/);
  assert.match(html, /value="software"/);
  assert.match(html, /value="computer-science" selected=""/);
  assert.match(html, /value="software-engineering" selected=""/);
  assert.match(html, /href="\/jobs\?q=software&amp;major=computer-science&amp;niche=software-engineering&amp;remote=true"/);
  assert.match(html, /<span>Filters \((?:<!-- -->)?3(?:<!-- -->)?\)<\/span>/);
  assert.doesNotMatch(html, /cursor=/);
});

test("job details keep the filtered return path and reject external return targets", async () => {
  const jobs = await htmlFor("/jobs?q=software&remote=true");
  const detailHref = jobs.match(
    /href="(\/jobs\/job_[a-f0-9]+#from=[^"]+)"/,
  )?.[1]?.replaceAll("&amp;", "&");
  assert.ok(detailHref, "a filtered feed card should include a return path");
  const jobId = detailHref.match(/\/jobs\/(job_[a-f0-9]+)/)?.[1];
  assert.ok(jobId);
  // Fragments stay in the browser, so each job has one address on the server.
  assert.equal(returnPathFromFragment(new URL(detailHref, "https://timley.dev").hash),
    `/jobs?q=software&remote=true#listing-${jobId}`);
  assert.doesNotMatch(jobs, /returnTo=/);

  const detail = await htmlFor(`/jobs/${jobId}`);
  assert.match(detail, /class="back-link" href="\/jobs"/);
  assert.match(detail, /Back to job results/);
  assert.match(detail, /Match your résumé to this role/);
  assert.ok(detail.includes('/resume-match?job=' + jobId));
  assert.doesNotMatch(detail, /returnTo=/);

  const old = await render(`/jobs/${jobId}?returnTo=${encodeURIComponent(`/inbox#listing-${jobId}`)}&utm_source=share`);
  assert.equal(old.status, 308);
  const moved = new URL(old.headers.get("location"), "http://localhost");
  assert.equal(moved.pathname + moved.search, `/jobs/${jobId}?utm_source=share`);
  assert.equal(returnPathFromFragment(moved.hash), `/inbox#listing-${jobId}`);

  for (const unsafeReturnPath of [
    "https://evil.example/jobs",
    "//evil.example/jobs",
    "/\\\\evil.example/jobs",
    "/account",
  ]) {
    const unsafe = await render(`/jobs/${jobId}?returnTo=${encodeURIComponent(unsafeReturnPath)}`);
    assert.equal(new URL(unsafe.headers.get("location"), "http://localhost").href, `http://localhost/jobs/${jobId}`);
    assert.equal(returnPathFromFragment(`#from=${encodeURIComponent(unsafeReturnPath)}`), "/jobs");
  }
  assert.equal(returnPathFromFragment("#from=%E0%A4%A"), "/jobs", "malformed fragments are ignored");
  assert.equal(returnPathFromFragment("#main-content"), "/jobs");
});

test("the old sources route leaves the UI and saved jobs remain local", async () => {
  const [sources, saved] = await Promise.all([
    render("/sources"),
    htmlFor("/saved"),
  ]);

  assert.ok([307, 308].includes(sources.status));
  assert.match(sources.headers.get("location") ?? "", /\/how-it-works#sources$/);

  assert.match(saved, /<h1>Application tracker<\/h1>/);
  assert.match(saved, /Add job/);
  assert.match(saved, /Your tracker and notes stay in this browser/);
  assert.ok(saved.includes('href="/account">Back up jobs and searches'));
  assert.match(saved, /<meta name="robots" content="noindex, follow"\/>/);
  assert.match(saved, /<link rel="canonical" href="https:\/\/timley\.dev\/saved"\/>/);
});

test("crawl metadata stays canonical and missing routes return a real 404", async () => {
  const [jobs, robotsResponse, sitemapResponse, missingJob, missingPage] = await Promise.all([
    htmlFor("/jobs?q=software"),
    render("/robots.txt"),
    render("/sitemap.xml"),
    render("/jobs/job_missing"),
    render("/definitely-missing"),
  ]);

  assert.match(jobs, /<link rel="canonical" href="https:\/\/timley\.dev\/jobs"\/>/);
  assert.match(jobs, /<meta property="og:url" content="https:\/\/timley\.dev\/jobs"\/>/);

  assert.equal(robotsResponse.status, 200);
  assert.match(robotsResponse.headers.get("content-type") ?? "", /^text\/plain\b/i);
  const robots = await robotsResponse.text();
  assert.match(robots, /Disallow: \/api\//);
  // Filter combinations are endless and already canonicalize to one page.
  assert.match(robots, /Disallow: \/jobs\?/);
  assert.doesNotMatch(robots, /Disallow: \/jobs\/?\s*$/m, "job pages stay crawlable");
  assert.match(robots, /Sitemap: https:\/\/timley\.dev\/sitemap\.xml/);

  assert.equal(sitemapResponse.status, 200);
  assert.match(sitemapResponse.headers.get("content-type") ?? "", /^application\/xml\b/i);
  const sitemap = await sitemapResponse.text();
  assert.ok(sitemap.includes("<loc>https://timley.dev/resume-match</loc>"));
  assert.match(sitemap, /<loc>https:\/\/timley\.dev<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/timley\.dev\/jobs<\/loc>/);
  assert.doesNotMatch(sitemap, /\/saved<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/timley\.dev\/how-it-works<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/timley\.dev\/internships\/[a-z0-9-]+<\/loc>\s*<lastmod>/);
  assert.match(sitemap, /<loc>https:\/\/timley\.dev\/internships\/in\/[a-z-]+<\/loc>\s*<lastmod>/);
  assert.match(sitemap, /<loc>https:\/\/timley\.dev\/internships\/category\/software-engineering<\/loc>\s*<lastmod>/);
  assert.match(sitemap, /<loc>https:\/\/timley\.dev\/jobs\/job_[a-f0-9]{16}<\/loc>\s*<lastmod>/);

  for (const response of [missingJob, missingPage]) {
    assert.equal(response.status, 404);
    const html = await response.text();
    assert.match(html, /We couldn’t find that page/);
    assert.match(html, /<meta name="robots" content="noindex"\/>/);
  }
});

test("company pages list that employer's roles and are linked from each listing", async () => {
  const jobsHtml = await htmlFor("/jobs");
  const jobId = jobsHtml.match(/\/jobs\/(job_[a-f0-9]+)/)?.[1];
  assert.ok(jobId, "the feed should expose a detail route");
  const detail = await htmlFor(`/jobs/${jobId}`);
  const [, slug, company] = detail.match(/<a class="company-link" href="\/internships\/([a-z0-9-]+)">([^<]+)<\/a>/) ?? [];
  assert.ok(slug && company, "job details link to the company page");
  assert.match(detail, new RegExp(`href="/internships/${slug}">See every open role at `));

  const html = await htmlFor(`/internships/${slug}`);
  assert.match(html, new RegExp(`<title>${company} internships and new-grad jobs · Timley</title>`));
  assert.match(html, new RegExp(`<link rel="canonical" href="https://timley\\.dev/internships/${slug}"/?>`));
  assert.match(html, new RegExp(`<h1>${company} internships and new-grad jobs</h1>`));
  assert.match(html, /"@type":"BreadcrumbList"/);
  const companies = [...html.matchAll(/<h3 id="company-group-\d+-heading">([^<]+)<\/h3>/g)].map((match) => match[1]);
  assert.ok(companies.length > 0, "the company page lists roles");
  assert.ok(companies.every((name) => name === company), "only that company's roles are listed");

  assert.match(html, /<div class="share-link"><button type="button">Share this page<\/button>/);
  assert.match(detail, /<div class="share-link"><button type="button">Share this job<\/button>/);

  // A shared link's UTM tags never leak into the canonical URL.
  const tagged = await htmlFor(`/jobs/${jobId}?utm_source=share&utm_medium=link&utm_campaign=job`);
  assert.match(tagged, new RegExp(`<link rel="canonical" href="https://timley\\.dev/jobs/${jobId}"/?>`));
  const taggedCompany = await htmlFor(`/internships/${slug}?utm_source=share&utm_medium=link&utm_campaign=company`);
  assert.match(taggedCompany, new RegExp(`<link rel="canonical" href="https://timley\\.dev/internships/${slug}"/?>`));

  for (const missing of ["/internships/no-such-company", "/internships/Not%20A%20Slug"]) {
    const response = await render(missing);
    assert.equal(response.status, 404, missing);
    assert.match(await response.text(), /<meta name="robots" content="noindex"\/>/);
  }
});

test("state pages list that state's roles and appear in the sitemap", async () => {
  const sitemap = await (await render("/sitemap.xml")).text();
  const slug = sitemap.match(/<loc>https:\/\/timley\.dev\/internships\/in\/([a-z-]+)<\/loc>\s*<lastmod>/)?.[1];
  assert.ok(slug, "the sitemap lists at least one state page");
  const name = slug.split("-").map((word) => word === "of" ? word : word[0].toUpperCase() + word.slice(1)).join(" ");

  const html = await htmlFor(`/internships/in/${slug}`);
  assert.match(html, new RegExp(`<title>Internships and new-grad jobs in ${name} · Timley</title>`));
  assert.match(html, new RegExp(`<link rel="canonical" href="https://timley\\.dev/internships/in/${slug}"/?>`));
  assert.match(html, new RegExp(`<h1>Internships and new-grad jobs in ${name}</h1>`));
  assert.match(html, /"@type":"BreadcrumbList"/);
  const total = Number(html.match(/<p>(\d+) open roles? in /)?.[1]);
  assert.ok(total > 0, "the state page lists roles");

  for (const missing of ["/internships/in/atlantis", "/internships/in/CO", "/internships/in/co"]) {
    const response = await render(missing);
    assert.equal(response.status, 404, missing);
    assert.match(await response.text(), /<meta name="robots" content="noindex"\/>/);
  }
});

test("new this week page groups recent finds by day and appears in the sitemap", async () => {
  const sitemap = await (await render("/sitemap.xml")).text();
  assert.match(sitemap, /<loc>https:\/\/timley\.dev\/internships\/new<\/loc>\s*<lastmod>/);

  const html = await htmlFor("/internships/new");
  assert.match(html, /<title>New internships and new-grad jobs this week · Timley<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/timley\.dev\/internships\/new"\/?>/);
  assert.match(html, /<h1>New internships and new-grad jobs this week<\/h1>/);
  assert.match(html, /"@type":"BreadcrumbList"/);
  assert.match(html, /<time dateTime="\d{4}-\d{2}-\d{2}">Found [A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}<\/time>/);
  assert.match(html, /href="\/feed\.xml"/);
  assert.match(html, /href="\/internships\/category\/[a-z-]+"/);
  assert.ok((html.match(/class="job-card"/g) ?? []).length > 0, "the page lists roles");
  assert.ok(Number(html.match(/<p>([\d,]+) roles? Timley found in the last 7 days/)?.[1]?.replace(/,/g, "")) > 0);
  // A static route, not a company slug.
  assert.doesNotMatch(html, /Company not found/);
  const home = await htmlFor("/");
  assert.match(home, /href="\/internships\/new">New this week<\/a>/);
});

test("category pages list that specialization's roles and appear in the sitemap", async () => {
  const html = await htmlFor("/internships/category/software-engineering");
  assert.match(html, /<title>Software Engineering internships and new-grad jobs · Timley<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/timley\.dev\/internships\/category\/software-engineering"\/?>/);
  assert.match(html, /<h1>Software Engineering internships and new-grad jobs<\/h1>/);
  assert.match(html, /"@type":"BreadcrumbList"/);
  const total = Number(html.match(/<p>(\d+) open roles? in Software Engineering/)?.[1]);
  assert.ok(total > 0, "the category page lists roles");

  for (const missing of ["/internships/category/basket-weaving", "/internships/category/all", "/internships/category/Software-Engineering"]) {
    const response = await render(missing);
    assert.equal(response.status, 404, missing);
    assert.match(await response.text(), /<meta name="robots" content="noindex"\/>/);
  }
});

test("job details use record-specific metadata and clear the site-wide image", async () => {
  const jobsHtml = await htmlFor("/jobs");
  const firstJobId = jobsHtml.match(/\/jobs\/(job_[a-f0-9]+)/)?.[1];
  const feedLogoDomain = jobsHtml.match(
    /class="company-logo company-logo-row" aria-hidden="true" data-company-domain="([^"]+)"/,
  )?.[1];
  assert.ok(firstJobId, "the feed should expose a detail route");
  assert.ok(feedLogoDomain, "the first feed row should expose a real company logo domain");

  const detail = await htmlFor(`/jobs/${firstJobId}`);
  const title = detail.match(/<title>([^<]+)<\/title>/)?.[1] ?? "";
  const visibleTitle = detail.match(/<h1>([^<]+)<\/h1>/)?.[1] ?? "";
  const detailLogoDomain = detail.match(
    /class="company-logo company-logo-detail" aria-hidden="true" data-company-domain="([^"]+)"/,
  )?.[1];

  assert.ok(title.includes(visibleTitle));
  assert.match(detail, new RegExp(`<link rel="canonical" href="https://timley\\.dev/jobs/${firstJobId}"`));
  assert.equal(detailLogoDomain, feedLogoDomain, "detail should retain the feed's company logo mapping");
  assert.equal(
    (detail.match(/class="company-logo company-logo-detail"/g) ?? []).length,
    1,
  );
  assert.doesNotMatch(detail, /company-emoji/);
  assert.match(detail, /Apply now/);
  assert.match(detail, /Apply opens the employer’s website in a new tab/);
  assert.match(detail, /About this listing/);
  assert.match(detail, /Similar openings/);
  assert.match(detail, /class="autofill-tip"/);
  assert.match(detail, /<span>Date source<\/span><strong>(?:First observed by Timley|Verified employer date|Source-reported date)<\/strong>/);
  assert.match(detail, /<span>Feed last checked<\/span><strong><time dateTime="[^"]+">[^<]+UTC<\/time><\/strong>/);
  assert.match(detail, /Not in the listing: (?:<!-- -->)?pay|The pay shown here comes from the listing/);
  assert.doesNotMatch(detail, /is hiring for this early-career/);
  assert.match(detail, /<dt>Date<\/dt><dd><strong class="recency recency-(?:newest|fresh|recent|aging|old)"/);
  assert.doesNotMatch(detail, /Source details|Primary source|Contributing sources/);
  assert.match(detail, /class="apply" href="https:\/\/[^"]+" target="_blank" rel="noopener noreferrer"/);
  assert.doesNotMatch(detail, /property="og:image"|name="twitter:image"/);
  assert.match(detail, new RegExp(`<meta property="og:url" content="https://timley\\.dev/jobs/${firstJobId}"/?>`));
  const description = detail.match(/<meta name="description" content="([^"]*)"\/?>/)?.[1] ?? "";
  assert.ok(description.length > 0 && description.length <= 160, "job descriptions should fit search snippets");
  const detailJsonLd = [...detail.matchAll(/<script type="application\/ld\+json">([^<]+)<\/script>/g)]
    .map((match) => JSON.parse(match[1]));
  const breadcrumb = detailJsonLd.find((node) => node["@type"] === "BreadcrumbList");
  assert.equal(breadcrumb?.itemListElement.at(-1).item, `https://timley.dev/jobs/${firstJobId}`);
  for (const posting of detailJsonLd.filter((node) => node["@type"] === "JobPosting")) {
    assert.ok(posting.description && posting.datePosted && posting.hiringOrganization?.name);
    assert.ok(posting.jobLocation || posting.jobLocationType === "TELECOMMUTE");
  }
});

test("shared caches may keep public pages but never personal ones", async () => {
  const jobId = (await htmlFor("/jobs")).match(/\/jobs\/(job_[a-f0-9]+)/)[1];
  // Vercel's CDN needs its own policy, and no no-store in Cache-Control.
  for (const path of ["/", "/jobs", "/jobs?q=software", `/jobs/${jobId}`, "/internships", "/internships/new",
    "/internships/category/software-engineering", "/pay", "/api/jobs", "/api/jobs/highlights?view=home",
    "/feed.xml", "/sitemap.xml"]) {
    const response = await render(path);
    const policy = response.headers.get("cache-control") ?? "";
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("vercel-cdn-cache-control") ?? "", /^public, max-age=\d+, stale-while-revalidate=\d+$/, path);
    assert.match(policy, /^public, max-age=\d+/, path);
    // Browsers obey stale-while-revalidate too, and would reopen an expired page.
    assert.doesNotMatch(policy, /no-store|no-cache|private|stale-while-revalidate/, path);
    assert.equal(response.headers.has("set-cookie"), false, path);
  }
  for (const path of ["/saved", "/today", "/inbox", "/account", "/autofill", "/practice", "/resume-match",
    "/api/jobs/new?days=1", "/api/health/jobs"]) {
    const { headers } = await render(path);
    assert.doesNotMatch(headers.get("cache-control") ?? "", /s-maxage/, path);
    assert.equal(headers.has("vercel-cdn-cache-control"), false, path);
  }
});

test("pages allow only nonce-bearing inline scripts", async () => {
  const nonces = new Set();
  for (const path of ["/", "/jobs", "/saved", "/how-it-works", "/definitely-missing"]) {
    const response = await render(path);
    const policy = response.headers.get("content-security-policy") ?? "";
    const scriptSrc = policy.split(";").map((part) => part.trim()).find((part) => part.startsWith("script-src")) ?? "";
    const nonce = scriptSrc.match(/'nonce-([A-Za-z0-9+/=]{16,})'/)?.[1];
    assert.ok(nonce, `${path} should send a script nonce`);
    assert.doesNotMatch(scriptSrc, /unsafe-inline|unsafe-eval/, path);
    assert.match(policy, /frame-ancestors 'none'/, path);
    nonces.add(nonce);

    const html = await response.text();
    const inlineScripts = [...html.matchAll(/<script\b([^>]*)>/g)]
      .map((match) => match[1])
      .filter((attributes) => !/\bsrc=/.test(attributes) && !/type="application\/ld\+json"/.test(attributes));
    assert.ok(inlineScripts.length > 0, `${path} should include framework inline scripts`);
    for (const attributes of inlineScripts) {
      assert.ok(attributes.includes(`nonce="${nonce}"`), `${path} inline script without the page nonce: <script${attributes}>`);
    }
  }
  assert.equal(nonces.size, 5, "every response needs a fresh nonce");

  const api = await render("/api/jobs");
  assert.doesNotMatch(api.headers.get("content-security-policy") ?? "", /nonce-/, "API routes are not page renders");

  // Vercel builds a root middleware.* file as a separate Edge function in this
  // framework-less project, which cannot resolve app imports and fails the
  // deployment. The nonce must stay in proxy.ts, which vinext bundles.
  for (const name of ["middleware.ts", "middleware.js", "middleware.mjs"]) {
    await assert.rejects(readFile(new URL(`../${name}`, import.meta.url)), `${name} must not exist`);
  }
  await readFile(new URL("../proxy.ts", import.meta.url));
});

test("the web app manifest is served with installable icons", async () => {
  const response = await render("/manifest.webmanifest");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^application\/manifest\+json\b/i);
  const manifest = await response.json();
  assert.equal(manifest.short_name, "Timley");
  assert.equal(manifest.start_url, "/");
  assert.deepEqual(manifest.icons.map((icon) => icon.sizes), ["192x192", "512x512", "512x512"]);
  for (const icon of manifest.icons) {
    await readFile(new URL(`../public${icon.src}`, import.meta.url));
  }
});

test("job metadata is in the document head for browsers and every crawler", async () => {
  const jobsHtml = await htmlFor("/jobs");
  const jobId = jobsHtml.match(/\/jobs\/(job_[a-f0-9]+)/)?.[1];
  assert.ok(jobId);
  assert.match(jobsHtml, /<div class="company-job-group" role="group" aria-labelledby="company-group-0-heading">/);
  assert.doesNotMatch(jobsHtml, /<section class="company-job-group"/, "company groups should not be duplicate landmarks");
  for (const userAgent of [
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "facebookexternalhit/1.1",
  ]) {
    const response = await render(`/jobs/${jobId}`, { "user-agent": userAgent });
    assert.equal(response.status, 200);
    const head = (await response.text()).split("</head>")[0];
    assert.match(head, /<title>[^<]+ · Timley<\/title>/, userAgent);
    assert.match(head, /<meta name="description" content="[^"]+"\/?>/, userAgent);
    assert.match(head, new RegExp(`<link rel="canonical" href="https://timley\\.dev/jobs/${jobId}"`), userAgent);
  }
});


test("alerts builds a copyable filtered RSS URL and explains delivery", async () => {
  const html = await htmlFor("/alerts?level=internship&category=software-engineering&location=CO&fresh=true");
  assert.match(html, /Get new roles in Discord, Slack or email/);
  assert.match(html, /https:\/\/timley\.dev\/feed\.xml\?level=internship&amp;category=software-engineering&amp;location=CO&amp;fresh=true/);
  assert.match(html, /Copy feed URL/);
  assert.match(html, /\/feed subscribe/);
  assert.match(html, /RSS-to-email/);
  assert.match(html, /not instant/);
  assert.match(html, /<label[^>]*for="feed-url"/);
  const all = await htmlFor("/alerts");
  assert.match(all, /value="https:\/\/timley\.dev\/feed\.xml"/);
  const unknown = await htmlFor("/alerts?level=bad&category=bad&location=Atlantis&fresh=no");
  assert.match(unknown, /value="https:\/\/timley\.dev\/feed\.xml"/);
  const home = await htmlFor("/");
  assert.match(home, /href="\/alerts">Job alerts<\/a>/);
});


test("alerts state links distinguish Washington from DC", async () => {
  const wa = await htmlFor("/alerts?location=WA");
  assert.match(wa, /value="https:\/\/timley\.dev\/feed\.xml\?location=WA"/);
  const dc = await htmlFor("/alerts?location=DC");
  assert.match(dc, /value="https:\/\/timley\.dev\/feed\.xml\?location=DC"/);
  assert.match(dc, /value="DC" selected="">District of Columbia/);
});

test("discovery and application tools are linked, canonical and crawlable", async () => {
  const home = await htmlFor("/");
  const sitemap = await (await render("/sitemap.xml")).text();
  for (const path of ["/internships", "/autofill", "/alerts"]) {
    assert.ok(home.includes(`href="${path}"`));
    assert.ok(sitemap.includes(`<loc>https://timley.dev${path}</loc>`));
    const html = await htmlFor(path);
    assert.ok(html.includes(`rel="canonical" href="https://timley.dev${path}"`));
    assert.doesNotMatch(html, /name="robots" content="noindex/);
  }
  const directory = await htmlFor("/internships");
  assert.match(directory, /href="\/internships\/category\/software-engineering"/);
  assert.match(directory, /href="\/internships\/in\/[a-z-]+"/);
  assert.match(directory, /href="\/internships\/[a-z-]+"/);
  assert.match(directory, /"@type":"BreadcrumbList"/);
  const autofill = await htmlFor("/autofill");
  assert.match(autofill, /href="\/timley-autofill.zip"/);
  assert.doesNotMatch(autofill, /<form|<input/);
  assert.match(autofill, /never submits an application/);
});

test("a filtered job search keeps the same filters for alerts and drops unrelated URL parameters", async () => {
  const query = "level=internship&q=systems&term=summer-2027&remote=true&unrestricted=true";
  const escaped = query.replaceAll("&", "&amp;");
  const jobs = await htmlFor("/jobs?" + query);
  assert.ok(jobs.includes(`href="/alerts?search=1&amp;${escaped}"`));
  const alerts = await htmlFor("/alerts?search=1&" + query + "&cursor=invalid&other=untrusted");
  assert.ok(alerts.includes(`value="https://timley.dev/feed.xml?${escaped}"`));
  assert.ok(alerts.includes(`href="/jobs?${escaped}"`));
  assert.match(alerts, /Hide sponsorship limits/);
  assert.match(alerts, /rel="canonical" href="https:\/\/timley.dev\/alerts"/);
});

test("daily picks are discoverable without exposing personal data in the server page", async () => {
  const home = await htmlFor("/");
  const today = await htmlFor("/today");
  assert.match(home, /href="\/today"/);
  assert.match(today, /<h1>Your daily picks<\/h1>/);
  assert.match(today, /rel="canonical" href="https:\/\/timley\.dev\/today"/);
  assert.doesNotMatch(today, /credential_key|token_hash|timley:daily:v1/);
});

test("résumé match publishes a single canonical page and initializes private fields in the browser", async () => {
  const html = await htmlFor("/resume-match?job=invalid");
  assert.ok(html.includes('<link rel="canonical" href="https://timley.dev/resume-match"'));
  assert.match(html, /<h1>Résumé match/);
  assert.doesNotMatch(html, /<textarea|<form class="match-editor"/);
});

test("the new-since-last-check inbox is linked from For you, renders privately and its API stays bounded", async () => {
  const [inboxPage, today] = await Promise.all([htmlFor("/inbox"), htmlFor("/today")]);
  assert.match(inboxPage, /<h1>New since your last check<\/h1>/);
  assert.match(inboxPage, /<meta name="robots" content="noindex, follow"\/>/);
  assert.doesNotMatch(inboxPage, /timley:inbox:v1|timley:searches:v1/);
  assert.match(today, /href="\/inbox"/);

  const api = async (query) => {
    const response = await render(`/api/jobs/new?${query}`, { accept: "application/json" });
    return { response, body: await response.json() };
  };
  const { response, body } = await api("level=internship&days=7&fresh=true");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control") ?? "", /private/);
  assert.ok(body.items.length > 0 && body.items.length <= 60);
  assert.ok(body.total >= body.items.length);
  assert.ok(Date.parse(body.coveredThrough) >= Date.parse(body.since));
  assert.ok(Date.parse(body.coveredThrough) - Date.parse(body.since) <= 7 * 86_400_000);
  assert.ok(body.items.every((item) => item.roleLevel === "Internship" && item.firstSeenAt > body.since));
  assert.ok(body.items.every((item, i, all) => i === 0 || all[i - 1].firstSeenAt > item.firstSeenAt ||
    (all[i - 1].firstSeenAt === item.firstSeenAt && all[i - 1].id < item.id)), "discovery order with ID tie-break");
  if (body.nextCursor) {
    const next = await api(`level=internship&fresh=true&cursor=${body.nextCursor}`);
    assert.equal(next.response.status, 200);
    const firstIds = new Set(body.items.map((item) => item.id));
    assert.ok(next.body.items.every((item) => !firstIds.has(item.id)));
    const wrong = await api(`level=new-grad&cursor=${body.nextCursor}`);
    assert.equal(wrong.response.status, 409);
  }
  for (const bad of ["days=8", "days=0", "since=yesterday", "since=2026-12-01T00:00:00%2B01:00"]) {
    assert.equal((await api(bad)).response.status, 400, bad);
  }

  const jobId = body.items[0].id;
  assert.equal(returnPathFromFragment(new URL(jobDetailHref(jobId, `/inbox#listing-${jobId}`), "https://timley.dev").hash),
    `/inbox#listing-${jobId}`);
});

test("interview practice room publishes a canonical page, links from My jobs and Daily picks, and keeps private drafts in the browser", async () => {
  const html = await htmlFor("/practice?job=invalid");
  assert.ok(html.includes('<link rel="canonical" href="https://timley.dev/practice"'));
  assert.match(html, /<h1>Interview practice room<\/h1>/);
  assert.doesNotMatch(html, /<textarea|timley:interview-practice:v1/);

  const saved = await htmlFor("/saved");
  assert.ok(saved.includes('href="/practice"'));

  const today = await htmlFor("/today");
  assert.ok(today.includes('href="/practice"'));

  const sitemap = await (await render("/sitemap.xml")).text();
  assert.ok(sitemap.includes("<loc>https://timley.dev/practice</loc>"));

  const response = await render("/practice");
  const policy = response.headers.get("content-security-policy") ?? "";
  assert.match(policy, /script-src 'self' 'nonce-[A-Za-z0-9+/=]{16,}'/);
});

test("primary navigation and student tools are discoverable across the public and private pages", async () => {
  for (const path of ["/", "/jobs", "/inbox", "/today", "/saved", "/practice", "/resume-match", "/autofill", "/alerts"]) {
    const html = await htmlFor(path);
    const header = html.match(/<header class="site-header">([\s\S]*?)<\/header>/)?.[1] ?? "";
    for (const url of ["/jobs", "/inbox", "/today", "/saved", "/practice", "/resume-match", "/autofill", "/alerts"]) {
      assert.ok(header.includes('href="' + url + '"'), path + " links to " + url);
    }
    assert.equal((header.match(/aria-current="page"/g) ?? []).length, 1);
    assert.ok(header.includes('href="' + path + '" aria-current="page"'));
    assert.doesNotMatch(header, /timley:saved-jobs|timley:inbox/);
  }
});

test("suggestions share a small public directory, and no-match pages offer counted search links", async () => {
  const response = await render("/api/jobs/suggestions");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /public, max-age=600/);
  const directory = await response.json();
  assert.deepEqual(Object.keys(directory).sort(), ["companies", "places", "titles"]);
  assert.ok(directory.titles.length > 0 && directory.titles.length <= 550);
  assert.ok(directory.companies.length > 0 && directory.companies.length <= 650);
  assert.ok(directory.places.length > 0 && directory.places.length <= 350);
  assert.ok(JSON.stringify(directory).length < 100000);
  const html = await htmlFor("/jobs?q=software&location=NotAnActualCity&level=internship");
  assert.match(html, /No jobs match those filters yet/);
  assert.ok(html.includes('href="/jobs?level=internship&amp;q=software"><span>Any location</span>'));
  assert.equal((html.match(/role="combobox"/g) ?? []).length, 2);
  for (const doc of [html, await htmlFor("/internships/category/software-engineering")]) {
    assert.equal((doc.match(/<h1[ >]/g) ?? []).length, 1);
  }
  assert.ok(html.includes("Save search"));
});

test("pay guide, filtered results, previews, RSS alerts and API agree on starting pay", async () => {
  const level = "internship";
  const home = await htmlFor("/");
  assert.ok(home.includes('class="pay-strip content-shell"') && home.includes('href="/pay"'));
  const guide = await htmlFor("/pay?level=" + level);
  assert.ok(guide.includes('rel="canonical" href="https://timley.dev/pay"'));
  assert.ok(guide.includes("Earnings calculator") && guide.includes("Median starting pay"));
  assert.ok(guide.includes('href="/jobs?level=internship&amp;pay=hour-25&amp;sort=pay"'));
  const query = "level=internship&pay=hour-25&sort=pay";
  const jobs = await htmlFor("/jobs?" + query);
  assert.ok(jobs.includes('name="pay"') && jobs.includes('name="sort"') && jobs.includes("Highest starting pay"));
  assert.ok(jobs.includes('class="rate-badge"') && jobs.includes('aria-label="Remove $25+/hr filter"'));
  const page = await (await render("/api/jobs?" + query)).json();
  const summary = await (await render("/api/jobs/highlights?level=" + level)).json();
  assert.ok(page.total > 0 && page.total === summary.hour.steps.find(step => step.floor === 25).count);
  assert.ok(Number.isFinite(Date.parse(page.through)) && typeof page.cached === "boolean");
  assert.ok(page.items.every((item, i) => item.payScale.unit === "hour" && item.payScale.min >= 25 &&
    (!i || item.payScale.min <= page.items[i - 1].payScale.min)));
  assert.ok((await htmlFor("/jobs/" + page.items[0].id)).replaceAll("<!-- -->", "").includes("Estimate my earnings"));
  const alerts = await htmlFor("/alerts?search=1&" + query);
  assert.ok(alerts.includes("$25+/hr") && alerts.includes("pay=hour-25&amp;sort=pay"));
  const rss = await (await render("/feed.xml?" + query)).text();
  assert.ok(rss.includes("/hr") && !rss.includes("k/yr"));
  const highlights = await (await render("/api/jobs/highlights?view=home")).json();
  assert.ok(highlights.latest.length > 0 && highlights.latest.length <= 6);
  assert.equal(highlights.total, 4416);
  assert.equal((await render("/api/internal/refresh-feed", {}, "POST")).status, 403);
});

test("accounts require same-origin JSON and never accept sessions in the body", async () => {
  const page = await htmlFor("/account");
  assert.match(page, /noindex/);
  assert.match(page, /class="login-link"/);
  const headers = { "content-type": "application/json", origin: "http://localhost" };
  const post = (body, h = headers) => render("/api/account", h, "POST", JSON.stringify(body));
  const guest = await post({ action: "read", session: "a".repeat(72) });
  assert.equal(guest.status, 200);
  assert.deepEqual(await guest.json(), { user: null });
  assert.match(guest.headers.get("cache-control"), /no-store/);
  assert.equal(guest.headers.get("set-cookie"), null);
  for (const [body, status, h] of [
    [{ action: "logout" }, 403, { "content-type": "application/json" }],
    [{ action: "logout" }, 403, { ...headers, origin: "https://other.example" }],
    [{ action: "read" }, 415, { ...headers, "content-type": "text/plain" }],
    [{ action: "delete", session: "a".repeat(72) }, 401],
    [{ action: "backup" }, 401],
    [{ action: "register", username: "username", password: "short" }, 400],
    [{ action: "login", username: "ab", password: "more-than-12-chars" }, 400],
    [{ action: "recover", username: "abc", password: "more-than-12-chars", recovery: "invalid" }, 400],
    [{ action: "read", input: "a".repeat(55001) }, 400],
  ]) {
    const response = await post(body, h);
    assert.equal(response.status, status, body.action);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
});
