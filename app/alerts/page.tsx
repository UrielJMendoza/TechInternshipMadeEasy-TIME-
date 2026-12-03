import { JOB_MAJOR_OPTIONS } from "@/lib/jobs";
import { SITE_URL, pageMetadata } from "@/lib/site";
import { SiteHeader } from "@/app/components/SiteHeader";
import { SiteFooter } from "@/app/components/SiteFooter";
import { FeedCopy } from "./FeedCopy";

export const metadata = pageMetadata({
  title: "Free job alerts | Timley",
  description: "Get free internship and new-grad alerts by email, Discord or Slack. Choose your role type, category and location.",
  path: "/alerts",
});

const stateNames = "Alabama,Alaska,Arizona,Arkansas,California,Colorado,Connecticut,Delaware,Florida,Georgia,Hawaii,Idaho,Illinois,Indiana,Iowa,Kansas,Kentucky,Louisiana,Maine,Maryland,Massachusetts,Michigan,Minnesota,Mississippi,Missouri,Montana,Nebraska,Nevada,New Hampshire,New Jersey,New Mexico,New York,North Carolina,North Dakota,Ohio,Oklahoma,Oregon,Pennsylvania,Rhode Island,South Carolina,South Dakota,Tennessee,Texas,Utah,Vermont,Virginia,Washington,West Virginia,Wisconsin,Wyoming,District of Columbia".split(",");
const stateCodes = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" ");
const states = stateCodes.map((code, index) => ({ code, name: stateNames[index] }));
const categories = JOB_MAJOR_OPTIONS.flatMap((major) => major.niches.filter((niche) => niche.id !== "all"));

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
  const feed = `${SITE_URL}/feed.xml${params.size ? `?${params}` : ""}`;
  return (
    <main id="main-content">
      <SiteHeader />
      <article className="method-shell">
        <header className="method-intro">
          <p className="eyebrow">Free job alerts</p>
          <h1>Get new roles in Discord, Slack or email</h1>
          <p>Choose the roles you want, then get new matches in your inbox or wherever you check updates.</p>
          <nav className="roundup-actions" aria-label="Alert delivery options">
            <a className="text-link" href="#email-alerts">Email alerts</a>
            <a className="text-link" href="#discord-alerts">Discord</a>
            <a className="text-link" href="#slack-alerts">Slack</a>
          </nav>
        </header>
        <div className="method-sections" style={{ display: "block" }}>
          <section aria-labelledby="choose-filters">
            <h2 id="choose-filters">Choose your roles</h2>
            <form action="/alerts" method="get" className="filter-form" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))", gap: "1rem" }}>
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
            <FeedCopy key={feed} url={feed} />
            <p><a className="text-link" href={feed}>Open this feed</a></p>
            <p>The feed includes up to 60 matching roles, newest found first. New in 24 h uses when Timley first saw a role, not its posting date. Leave it off if your reader checks less often.</p>
          </section>
          <section aria-labelledby="email-alerts">
            <h2 id="email-alerts">Get a daily email digest</h2>
            <p>Blogtrottr is a separate RSS-to-email service with a free, ad-supported option. You don’t need a Timley or Blogtrottr account.</p>
            <ol>
              <li>Choose your filters above, select <strong>Build feed URL</strong>, then copy the URL.</li>
              <li>Open Blogtrottr, paste the URL, enter your email there and select <strong>Daily digest</strong>.</li>
              <li>Confirm your subscription using the link Blogtrottr emails you.</li>
            </ol>
            <p><a className="button primary" href="https://blogtrottr.com/" rel="noreferrer">Open Blogtrottr</a></p>
            <p>Timley never receives your email address. You can unsubscribe from any digest.</p>
          </section>
          <section aria-labelledby="discord-alerts">
            <h2 id="discord-alerts">Discord</h2>
            <p>In a server you manage, choose an RSS bot with a free tier and add this feed. Use its channel delivery option, or create a webhook in the destination channel and give that URL only to the bot. Keep webhook URLs private. Bot limits may vary.</p>
          </section>
          <section aria-labelledby="slack-alerts">
            <h2 id="slack-alerts">Slack</h2>
            <p>Install Slack’s RSS app, then send <code style={{ overflowWrap: "anywhere" }}>/feed subscribe {feed}</code> in your chosen channel. Your workspace may require an admin to install the app.</p>
            <a className="text-link" href="https://slack.com/help/articles/218688467-Add-RSS-feeds-to-Slack">Slack RSS setup instructions</a>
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
