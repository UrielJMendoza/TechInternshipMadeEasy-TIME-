import { JOB_MAJOR_OPTIONS, parseFilters, serializeFilters } from "@/lib/jobs";
import { SITE_URL, pageMetadata } from "@/lib/site";
import { SiteHeader } from "@/app/components/SiteHeader";
import { SiteFooter } from "@/app/components/SiteFooter";
import { searchLabel } from "@/lib/inbox";
import { FeedCopy } from "./FeedCopy";

export const metadata = pageMetadata({
  title: "Free job alerts | Timley",
  description: "Build a filtered RSS feed for internship and new-grad alerts in Discord, Slack or email.",
  path: "/alerts",
});

const stateNames = "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming,District of Columbia".split(",");
const stateCodes = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" ");
const states = stateCodes.map((code, index) => ({ code, name: stateNames[index] }));
const categories = JOB_MAJOR_OPTIONS.flatMap((major) => major.niches.filter((niche) => niche.id !== "all"));

const toggles: Record<string, string> = {
  remote: "Remote", fresh: "New in 24 h", sponsorship: "Confirmed sponsorship", unrestricted: "Hide sponsorship limits",
};

type Params = Record<string, string | string[] | undefined>;
export default async function AlertsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const input = await searchParams;
  const level = input.level === "internship" || input.level === "new-grad" ? input.level : "";
  const category = categories.some((item) => item.id === input.category) ? String(input.category) : "";
  const state = states.some((state) => state.code === input.location) ? String(input.location) : "";
  const fresh = input.fresh === "true";
  const params = new URLSearchParams();
  if (level) params.set("level", level);
  if (category) params.set("category", category);
  if (state) params.set("location", state);
  if (fresh) params.set("fresh", "true");
  const search = input.search === "1" ? serializeFilters(parseFilters(input)) : "";
  const query = search || params.toString();
  const feed = `${SITE_URL}/feed.xml${query ? `?${query}` : ""}`;
  return (
    <main id="main-content">
      <SiteHeader active="alerts" />
      <article className="method-shell">
        <header className="method-intro">
          <p className="eyebrow">Free RSS feeds</p>
          <h1>Get new roles in Discord, Slack or email</h1>
          <p>Choose your filters, copy the feed, then subscribe with a reader or service you use.</p>
        </header>
        <div className="method-sections alerts-content">
          <section aria-labelledby="choose-filters">
            <h2 id="choose-filters">{search ? "Alerts for your search" : "Choose your roles"}</h2>
            {search ? (
              <>
                <p>{Array.from(new URLSearchParams(search), ([key, value]) =>
                  key === "pay" || key === "sort" ? searchLabel(new URLSearchParams([[key, value]]).toString()) : toggles[key] ?? (["major", "level", "niche", "term"].includes(key) ? value.replaceAll("-", " ") : value)).join(" · ")}</p>
                <a className="text-link" href={`/jobs?${search}`}>View or change search</a>
              </>
            ) : (
              <form action="/alerts" method="get" className="filter-form">
                <label className="filter-field"><span className="field-label">Role type</span>
                  <select name="level" defaultValue={level}>
                    <option value="">All roles</option><option value="internship">Internships</option><option value="new-grad">New grad</option>
                  </select>
                </label>
                <label className="filter-field"><span className="field-label">Category</span>
                  <select name="category" defaultValue={category}>
                    <option value="">All categories</option>
                    {categories.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select>
                </label>
                <label className="filter-field"><span className="field-label">State</span>
                  <select name="location" defaultValue={state}>
                    <option value="">All locations</option>
                    {states.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
                  </select>
                </label>
                <label><input type="checkbox" name="fresh" value="true" defaultChecked={fresh} /> New in 24 h</label>
                <button className="button primary" type="submit">Build feed URL</button>
              </form>
            )}
            <FeedCopy key={feed} url={feed} />
            <p><a className="text-link" href={feed}>Open this feed</a></p>
            <p>The feed includes up to 60 matching roles, newest found first. New in 24 h uses when Timley first saw a role, not its posting date. Leave it off if your reader checks less often.</p>
          </section>
          <section>
            <h2>Discord</h2>
            <p>In a server you manage, choose an RSS bot with a free tier and add this feed. Use its channel delivery option, or create a webhook in the destination channel and give that URL only to the bot. Keep webhook URLs private. Bot limits may vary.</p>
          </section>
          <section>
            <h2>Slack</h2>
            <p>Install Slack’s RSS app, then send <code style={{ overflowWrap: "anywhere" }}>/feed subscribe {feed}</code> in your chosen channel. Your workspace may require an admin to install the app.</p>
            <a className="text-link" href="https://slack.com/help/articles/218688467-Add-RSS-feeds-to-Slack">Slack RSS setup instructions</a>
          </section>
          <section>
            <h2>Email</h2>
            <p>Paste this URL into an RSS-to-email service, choose its free plan if available, and follow its email confirmation steps. Delivery timing and free limits depend on that service.</p>
          </section>
          <section>
            <h2>When alerts arrive</h2>
            <p>Timley’s feed is free and needs no Timley account. Delivery is not instant: it depends on source updates, Timley’s feed refresh and your reader’s polling interval. An older snapshot can delay new roles. Timley does not collect your email or webhook URL here.</p>
          </section>
        </div>
      </article>
      <SiteFooter />
    </main>
  );
}
