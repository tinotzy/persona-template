import type { Metadata } from "next";

import { CollectionHeader } from "@/components/catalog/collection-header";
import { CatalogBrowser } from "@/components/templates/catalog-browser";
import { getCatalog, getCatalogStats, getDataset } from "@/lib/data/dataset";
import { loadCatalog, type SearchParamsRecord } from "@/lib/data/pages";
import { formatCount } from "@/lib/format";
import { APP_META } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Alight Motion presets",
  description:
    "Alight Motion presets indexed with aspect ratio, photo slots, runtime and creator credit. Preview the MP4 before opening the original project.",
  alternates: { canonical: "/alight-motion" },
};

export default async function AlightMotionPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const params = await searchParams;
  const [result, stats, catalog, dataset] = await Promise.all([
    loadCatalog(params, { lockedApp: "alight-motion" }),
    getCatalogStats(),
    getCatalog(),
    getDataset(),
  ]);

  const appItems = catalog.filter((template) => template.app === "alight-motion");
  const creators = appItems.filter(
    (template) => template.creatorHandle !== null || template.creatorName !== null,
  ).length;
  const slotTally = new Map<string, number>();
  for (const template of appItems) {
    if (template.slots === null) continue;
    const key = String(template.slots);
    slotTally.set(key, (slotTally.get(key) ?? 0) + 1);
  }
  const commonSlot = Array.from(slotTally.entries()).sort((a, b) => b[1] - a[1])[0];

  return (
    <>
      <CollectionHeader
        accent="coral"
        eyebrow="Alight Motion"
        title="Preset Alight Motion"
        description={APP_META["alight-motion"].blurb}
        breadcrumb={[{ href: "/explore", label: "Katalog" }]}
        facts={[
          { label: "Preset tersimpan", value: formatCount(appItems.length) },
          { label: "Slot terbanyak", value: commonSlot ? `${commonSlot[0]} slot` : "—" },
          { label: "Kreator tercatat", value: formatCount(creators) },
          {
            label: "Di-snapshot",
            value: dataset.meta.capturedAt
              ? new Date(dataset.meta.capturedAt).toISOString().slice(0, 10)
              : "—",
          },
        ]}
      />

      <div className="shell mt-8 pb-4">
        <CatalogBrowser
          initial={result}
          initialQuery={result.query}
          lockedApp="alight-motion"
          emptyMessage={`No Alight Motion record matches those filters. The collection holds ${stats.alightMotion} presets — try clearing the ratio or slot filter.`}
        />
      </div>
    </>
  );
}
