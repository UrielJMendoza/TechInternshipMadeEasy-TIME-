const RETURN_PATH_ORIGIN = "https://timley.invalid";
const MAX_RETURN_PATH_LENGTH = 1_200;
const ALLOWED_RETURN_PATHS = new Set(["/", "/jobs", "/saved", "/today", "/inbox", "/internships/new"]);

type ReturnPathInput = string | string[] | null | undefined;

/**
 * Keeps job-detail back links inside Timley and limits them to pages that can
 * actually contain a job card. The origin check also catches browser URL
 * edge-cases such as backslash-based protocol-relative URLs.
 */
export function sanitizeJobReturnPath(
  input: ReturnPathInput,
): string {
  const candidate = Array.isArray(input) ? input[0] : input;
  if (
    !candidate ||
    candidate.length > MAX_RETURN_PATH_LENGTH ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//")
  ) {
    return "/jobs";
  }

  try {
    const parsed = new URL(candidate, RETURN_PATH_ORIGIN);
    if (
      parsed.origin !== RETURN_PATH_ORIGIN ||
      parsed.username ||
      parsed.password ||
      !ALLOWED_RETURN_PATHS.has(parsed.pathname)
    ) {
      return "/jobs";
    }

    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/jobs";
  }
}

// The return path travels in the URL fragment, which browsers keep to
// themselves. As a query parameter it gave every job one address per page and
// card that linked to it, so crawlers never ran out of pages to render.
const RETURN_FRAGMENT = "#from=";

export function jobDetailHref(jobId: string, returnPath: string): string {
  const path = sanitizeJobReturnPath(returnPath);
  return `/jobs/${encodeURIComponent(jobId)}${path === "/jobs" ? "" : RETURN_FRAGMENT + encodeURIComponent(path)}`;
}

/** Read the return path that `jobDetailHref` put in a job page's fragment. */
export function returnPathFromFragment(fragment: string): string {
  if (!fragment.startsWith(RETURN_FRAGMENT)) return "/jobs";
  try {
    return sanitizeJobReturnPath(decodeURIComponent(fragment.slice(RETURN_FRAGMENT.length)));
  } catch {
    return "/jobs";
  }
}

/**
 * Where an old `/jobs/<id>?returnTo=` link lives now, or null when the address
 * is already current. Bookmarks keep working and crawlers drop the duplicates.
 */
export function currentJobUrl(requested: URL): URL | null {
  const id = requested.pathname.match(/^\/jobs\/([^/]+)$/)?.[1];
  if (!id || !requested.searchParams.has("returnTo")) return null;
  const url = new URL(requested);
  url.searchParams.delete("returnTo");
  url.hash = new URL(jobDetailHref("job", requested.searchParams.get("returnTo") ?? ""), url).hash;
  return url;
}
