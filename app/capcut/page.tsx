import type { Metadata } from "next";

import { CollectionHeader } from "@/components/catalog/collection-header";
import { CatalogBrowser } from "@/components/templates/catalog-browser";
import { getCatalog, getCatalogStats, getDataset } from "@/lib/data/dataset";
import { loadCatalog, type SearchParamsRecord } from "@/lib/data/pages";
import { formatCount } from "@/lib/format";
import { APP_META } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CapCut templates",
  description:
    "Browse CapCut templates indexed by Persona Template: photo slot counts, aspect ratios, runtimes and MP4 previews straight from the published catalog.",
  alternates: { canonical: "/capcut" },
};

export default async function CapCutPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const params = await searchParams;
  const [result, stats, catalog, dataset] = await Promise.all([
    loadCatalog(params, { lockedApp: "capcut" }),
    getCatalogStats(),
    getCatalog(),
    getDataset(),
  ]);

  const appItems = catalog.filter((template) => template.app === "capcut");
  const withPreview = appItems.filter((template) => template.previewUrl !== null).length;
  const ratios = Array.from(
    new Set(appItems.map((template) => template.ratio).filter((ratio): ratio is string => Boolean(ratio))),
  );

  return (
    <>
      <CollectionHeader
        accent="blue"
        eyebrow="CapCut"
        title="CapCut templates"
        description={APP_META.capcut.blurb}
        breadcrumb={[{ href: "/explore", label: "Catalog" }]}
        facts={[
          { label: "Templates held", value: formatCount(appItems.length) },
          { label: "With MP4 preview", value: formatCount(withPreview) },
          { label: "Ratios seen", value: ratios.length > 0 ? ratios.slice(0, 2).join(" · ") : "—" },
          {
            label: "Upstream total",
            value:
              dataset.meta.upstreamTotal === null
                ? "—"
                : formatCount(dataset.meta.upstreamTotal),
          },
        ]}
      />

      <div className="shell mt-8 pb-4">
        <CatalogBrowser
          initial={result}
          initialQuery={result.query}
          lockedApp="capcut"
          emptyMessage={`No CapCut record matches those filters. The collection holds ${stats.capcut} CapCut templates — try clearing the ratio or slot filter.`}
        />
      </div>
    </>
  );
}
