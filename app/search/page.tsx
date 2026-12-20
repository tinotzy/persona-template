import type { Metadata } from "next";

import { CollectionHeader } from "@/components/catalog/collection-header";
import { CatalogBrowser } from "@/components/templates/catalog-browser";
import { getCatalogStats } from "@/lib/data/dataset";
import { loadCatalog, type SearchParamsRecord } from "@/lib/data/pages";
import { formatCount } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Cari template",
  description:
    "Cari di indeks Persona Template lewat judul, handle kreator, lagu, atau ID template — CapCut dan Alight Motion.",
  alternates: { canonical: "/search" },
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const params = await searchParams;
  const [result, stats] = await Promise.all([loadCatalog(params), getCatalogStats()]);
  const term = result.query.q;

  return (
    <>
      <CollectionHeader
        eyebrow="Search"
        title={term ? `Hasil untuk “${term}”` : "Cari di indeks"}
        description="Pencarian mencocokkan judul, handle kreator, kredit lagu, dan ID template. Yang keluar cuma record yang memang ada di katalog."
        facts={[
          { label: "Matches", value: formatCount(result.total) },
          { label: "CapCut", value: formatCount(stats.capcut) },
          { label: "Alight Motion", value: formatCount(stats.alightMotion) },
          { label: "Records", value: formatCount(stats.total) },
        ]}
      />

      <div className="shell mt-8 pb-4">
        <CatalogBrowser
          initial={result}
          initialQuery={result.query}
          emptyMessage="Nggak ada yang cocok. Coba kata yang lebih pendek, handle kreator, atau ID template."
        />
      </div>
    </>
  );
}
