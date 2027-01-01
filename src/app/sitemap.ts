import type { MetadataRoute } from "next";
import { forms } from "@/lib/forms/forms";
import { site } from "@/lib/site";
import { tools } from "@/lib/tools";

export default function sitemap(): MetadataRoute.Sitemap {
  const main = ["", "/apply", "/forms", "/forms/other", "/tools"];
  const pages = [
    ...main,
    ...forms.map((f) => `/forms/${f.id}`),
    ...tools.map((t) => `/tools/${t.id}`),
    "/privacy",
    "/terms",
  ];
  return pages.map((path) => ({ url: `${site.url}${path}`, lastModified: "2026-12-31" }));
}
