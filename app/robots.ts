import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Filtered searches and per-job tools repeat a page that is already
      // indexed, in endless combinations. Landing pages cover those searches.
      disallow: ["/api/", "/jobs?", "/alerts?", "/resume-match?", "/practice?"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
