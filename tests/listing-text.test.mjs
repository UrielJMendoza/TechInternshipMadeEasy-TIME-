import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import test from "node:test";

const source = stripTypeScriptTypes(await readFile(new URL("../lib/jobs/listing-text.ts", import.meta.url), "utf8"));
const {
  cleanCompany, cleanTitle, fieldsFromTitle, isStoreShift, parseLocation, withoutRepeatedPlace, workplaceInTitle,
} = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

test("the many spellings of one place read the same", () => {
  // Every input is text a source has supplied.
  for (const [raw, label] of [
    ["San Francisco, California, USA", "San Francisco, CA"],
    ["Santa Clara, California - United States of America", "Santa Clara, CA"],
    ["USA - California - Santa Clara", "Santa Clara, CA"],
    ["USA, CA, Pleasanton", "Pleasanton, CA"],
    ["USA VA Chantilly", "Chantilly, VA"],
    ["(USA) KY ASHLAND 01426 WM SUPER", "Ashland, KY"],
    ["665 Clyde Avenue, Mountain View, CA, USA", "Mountain View, CA"],
    ["Cambridge, Massachusetts,...", "Cambridge, MA"],
    ["Boise, Idaho, United States of...", "Boise, ID"],
    ["New York City, NY", "New York, NY"],
    ["New York, New York, United States", "New York, NY"],
    ["Aiken, US-SC, United States", "Aiken, SC"],
    ["Florence SC USA", "Florence, SC"],
    ["Germantown, MD USA", "Germantown, MD"],
    ["Waynesboro-Pennsylvania-United States of America", "Waynesboro, PA"],
    ["Gloucester,MA", "Gloucester, MA"],
    ["Durham, NC, New York, NY", "Durham, NC; New York, NY"],
    ["San Carlos, CA or Kent, WA", "San Carlos, CA; Kent, WA"],
    ["United States; Princeton, NJ", "Princeton, NJ"],
    ["USA", "United States"],
    ["California, USA +8", "California +8"],
    ["Austin, TX +2", "Austin, TX +2"],
  ]) assert.equal(parseLocation(raw).label, label, raw);
});

test("locations that are already clear, or not understood, keep their own words", () => {
  for (const raw of ["Columbus, IN", "Winston-Salem, NC", "Washington, DC", "Austin, TX; San Jose, CA", "Toronto, ON, Canada", "Lake Success, Nassau"]) {
    assert.equal(parseLocation(raw).label, raw);
  }
  assert.equal(parseLocation("San Francisco, New York").label, "San Francisco; New York, NY", "two cities, not a city in New York");
  assert.equal(parseLocation("New York, United States").label, "New York", "the city or the state");
});

test("the working arrangement comes only from words the source used", () => {
  assert.deepEqual(parseLocation("Remote in USA"), { label: "United States", workplace: "Remote" });
  assert.deepEqual(parseLocation("Pittsburgh, PA, United States (Hybrid)"), { label: "Pittsburgh, PA", workplace: "Hybrid" });
  assert.equal(parseLocation("Austin, TX").workplace, undefined);
  assert.equal(parseLocation("Austin, TX; Remote - USA").workplace, undefined, "one of several options");
  assert.equal(workplaceInTitle("Finance Intern III - Summer 2027 (Hybrid)"), "Hybrid");
  assert.equal(workplaceInTitle("Software Engineer Intern - Remote"), "Remote");
  assert.equal(workplaceInTitle("Software Engineer I (Remote Eligible)"), undefined);
  assert.equal(workplaceInTitle("Remote Sensing Intern"), undefined);
});

test("titles lose clutter without losing meaning", () => {
  assert.equal(cleanTitle("Software Engineer I (Req 1330)"), "Software Engineer I");
  assert.equal(cleanTitle("Cloud Architect - Req#4774"), "Cloud Architect");
  assert.equal(cleanTitle("ENGINEER - EMBEDDED SYSTEMS - ELECTRONICS"), "Engineer - Embedded Systems - Electronics");
  assert.equal(cleanTitle("QA INTERN - AI"), "QA Intern - AI");
  assert.equal(cleanTitle("Research &amp; Development Intern "), "Research & Development Intern");
  for (const title of ["iOS Engineer Intern", "eCommerce Engineering Intern", "2027 Summer Intern", "C++ Developer, New Grad", "Software Internship-2027"]) {
    assert.equal(cleanTitle(title), title);
  }
  assert.equal(withoutRepeatedPlace("Materials Co-op - Doctorate (Gloucester, MA)", "Gloucester, MA"), "Materials Co-op - Doctorate");
  assert.equal(withoutRepeatedPlace("Reliability Intern (La Crosse, WI)", "Austin, TX"), "Reliability Intern (La Crosse, WI)");
});

test("employers go by their everyday name", () => {
  assert.equal(cleanCompany("HP Inc."), "HP");
  assert.equal(cleanCompany("Aptima Inc. (All Jobs)"), "Aptima");
  assert.equal(cleanCompany("Apex Technology, Inc."), "Apex Technology");
  assert.equal(cleanCompany("stealth-startup-community"), "Stealth Startup Community");
  for (const name of ["Incyte", "The Boeing Company", "xAI", "Coca-Cola"]) assert.equal(cleanCompany(name), name);
});

test("plain titles place listings in the right field", () => {
  const unsorted = { category: "other", majorIds: ["all"], nicheIds: ["all"] };
  assert.deepEqual(fieldsFromTitle("Cybersecurity Intern", unsorted),
    { category: "security", majorIds: ["all", "computer-science"], nicheIds: ["all", "security"] });
  assert.deepEqual(fieldsFromTitle("IT Intern", unsorted).majorIds, ["all", "computer-science"]);
  assert.deepEqual(fieldsFromTitle("Design Intern", unsorted), unsorted, "unclear titles stay unsorted");
  const software = { category: "software", majorIds: ["all", "computer-science"], nicheIds: ["all", "software-engineering"] };
  assert.deepEqual(fieldsFromTitle("Cybersecurity Software Intern", software).nicheIds, ["all", "software-engineering", "security"]);
  assert.equal(fieldsFromTitle("Security Software Intern", software), software, "the importer already decided");
  const cloud = { category: "cloud", majorIds: ["all", "computer-science"], nicheIds: ["all", "cloud-infra"] };
  assert.deepEqual(fieldsFromTitle("Teacher - ST. CLOUD", cloud), unsorted);
  assert.equal(fieldsFromTitle("Cloud Engineer, St. Cloud", cloud), cloud);
  assert.equal(isStoreShift("Barista - Store# 05961"), true);
  assert.equal(isStoreShift("Software Engineer, App Store"), false);
});
