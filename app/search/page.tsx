import type { Metadata } from "next";

import { CollectionHeader } from "@/components/catalog/collection-header";
import { CatalogBrowser } from "@/components/templates/catalog-browser";
import { getCatalogStats } from "@/lib/data/dataset";
import { loadCatalog, type SearchParamsRecord } from "@/lib/data/pages";
import { formatCount } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Search templates",
  description:
    "Search the Persona Template index by title, creator handle, song or template ID across CapCut and Alight Motion.",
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
        title={term ? `Results for “${term}”` : "Search the index"}
        description="Search runs against titles, creator handles, song credits and template IDs. It only returns records that exist in the loaded catalog."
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
          emptyMessage="Nothing in the index matches that search. Try a shorter term, a creator handle, or a template ID."
        />
      </div>
    </>
  );
}
