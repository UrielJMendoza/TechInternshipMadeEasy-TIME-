/**
 * How long shared caches may reuse Timley's public responses.
 *
 * Vercel's CDN stores a function response only when Cache-Control has
 * `s-maxage` and no `no-store`. `max-age` alone reaches browsers, not the CDN,
 * so every crawler, feed reader and open tab ran the function. The hosting plan
 * meters that CPU time, and running out takes the site offline.
 *
 * Only responses that are the same for every visitor belong here. A cached page
 * repeats its script nonce until it is rendered again. The nonce and the HTML
 * are stored together, and a different URL is always a different render, so a
 * request still cannot choose content that matches a known nonce.
 */
function shared({ browser, fresh, stale }: { browser: number; fresh: number; stale: number }): string {
  return `public, max-age=${browser}, s-maxage=${fresh}, stale-while-revalidate=${stale}`;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;

/** Browsers always revalidate pages; FeedUpdate refreshes one that arrives stale. */
export const PAGE_CACHE = shared({ browser: 0, fresh: 5 * MINUTE, stale: HOUR });
/** Shorter than the 10-minute life of a results cursor, so cached pages can still load more. */
export const JOBS_API_CACHE = shared({ browser: MINUTE, fresh: MINUTE, stale: 2 * MINUTE });
export const RSS_CACHE = shared({ browser: 5 * MINUTE, fresh: 15 * MINUTE, stale: HOUR });
export const SITEMAP_CACHE = shared({ browser: 0, fresh: HOUR, stale: 24 * HOUR });

const PUBLIC_PAGES = new Set(["/", "/jobs", "/internships", "/pay", "/alerts", "/how-it-works"]);

/** The shared cache policy for a page, or null for pages that must not be stored. */
export function pageCacheControl(pathname: string): string | null {
  return PUBLIC_PAGES.has(pathname) || pathname.startsWith("/jobs/") || pathname.startsWith("/internships/")
    ? PAGE_CACHE
    : null;
}
