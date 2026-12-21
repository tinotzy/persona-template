import type { Metadata } from "next";

import { CollectionHeader } from "@/components/catalog/collection-header";
import { CatalogBrowser } from "@/components/templates/catalog-browser";
import { getCatalogStats, getDataset } from "@/lib/data/dataset";
import { loadCatalog, type SearchParamsRecord } from "@/lib/data/pages";
import { formatCount } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Explore the template catalog",
  description:
    "Filter the full Persona Template index by application, aspect ratio, duration and photo slots. CapCut templates and Alight Motion presets with real metadata and MP4 previews.",
  alternates: { canonical: "/explore" },
};

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const params = await searchParams;
  const [result, stats, dataset] = await Promise.all([
    loadCatalog(params),
    getCatalogStats(),
    getDataset(),
  ]);

  return (
    <>
      <CollectionHeader
        eyebrow="Katalog"
        title="Seluruh indeks"
        description="Semua record yang Persona Template pegang, bisa difilter per aplikasi, rasio, durasi, dan jumlah slot foto. Metadata dicerminkan dari indeks publik — field yang nggak ada ditandai nggak ada."
        facts={[
          { label: "Records", value: formatCount(stats.total) },
          { label: "CapCut", value: formatCount(stats.capcut) },
          { label: "Alight Motion", value: formatCount(stats.alightMotion) },
          {
            label: "Upstream",
            value: dataset.meta.upstreamTotal === null ? "—" : formatCount(dataset.meta.upstreamTotal),
          },
        ]}
      />

      <div className="shell mt-8 pb-4">
        <CatalogBrowser initial={result} initialQuery={result.query} />
      </div>
    </>
  );
}
