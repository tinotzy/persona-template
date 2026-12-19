import type { MetadataRoute } from "next";

import { getCatalog, getDataset } from "@/lib/data/dataset";
import { absoluteUrl } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [catalog, dataset] = await Promise.all([getCatalog(), getDataset()]);
  const snapshot = dataset.meta.capturedAt ? new Date(dataset.meta.capturedAt) : new Date();
  const lastModified = Number.isNaN(snapshot.getTime()) ? new Date() : snapshot;

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), lastModified, changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/explore"), lastModified, changeFrequency: "daily", priority: 0.9 },
    { url: absoluteUrl("/capcut"), lastModified, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/alight-motion"), lastModified, changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/search"), lastModified, changeFrequency: "weekly", priority: 0.4 },
    { url: absoluteUrl("/from-link"), lastModified, changeFrequency: "monthly", priority: 0.6 },
  ];

  const templateRoutes: MetadataRoute.Sitemap = catalog.map((template) => ({
    url: absoluteUrl(`/t/${template.id}`),
    lastModified,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  return [...staticRoutes, ...templateRoutes];
}
