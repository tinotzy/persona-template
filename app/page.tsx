import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Database, Github } from "lucide-react";

import { AppPanel } from "@/components/home/app-panel";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { SpotlightBand } from "@/components/home/spotlight-band";
import { TitleTicker } from "@/components/home/title-ticker";
import { FeaturedCard } from "@/components/templates/featured-card";
import { TemplateCard } from "@/components/templates/template-card";
import { ActionLink } from "@/components/ui/action-link";
import { SectionHeading } from "@/components/ui/section-heading";
import {
  getCatalog,
  getCatalogStats,
  getDataset,
  getEditorialConfig,
  getFeaturedTemplates,
  withDetails,
} from "@/lib/data/dataset";
import { formatCount } from "@/lib/format";
import { jsonLdScript } from "@/lib/json-ld";
import type { Template } from "@/lib/data/types";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: `${SITE.brand} — CapCut Templates & Alight Motion Presets`,
  description: SITE.description,
  alternates: { canonical: "/" },
};

// Home reads the live catalog at request time (see lib/data/dataset.ts), so it is
// rendered on demand instead of being frozen into a build-time snapshot.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [dataset, stats, catalog, featured, editorial] = await Promise.all([
    getDataset(),
    getCatalogStats(),
    getCatalog(),
    getFeaturedTemplates(),
    getEditorialConfig(),
  ]);

  const hero =
    (editorial.heroTemplateId ? dataset.byId.get(editorial.heroTemplateId) : undefined) ??
    featured[0] ??
    catalog[0] ??
    null;

  const pickedRaw = (featured.length > 0 ? featured : catalog).slice(0, 5);
  const freshRaw = [
    ...catalog.filter((item) => !item.relationOnly && !item.featured).slice(-8),
  ].reverse();
  const capcutRaw = catalog.filter((item) => item.app === "capcut").slice(0, 3);
  const alightRaw = catalog.filter((item) => item.app === "alight-motion").slice(0, 3);

  // The creator handle and song credit only exist on the detail endpoint, so the
  // rows the home page actually renders get one detail read each (capped).
  const rendered = await withDetails(
    Array.from(
      new Map(
        [...(hero ? [hero] : []), ...pickedRaw, ...freshRaw, ...capcutRaw, ...alightRaw].map(
          (item) => [item.id, item],
        ),
      ).values(),
    ),
  );
  const detailed = new Map(rendered.map((item) => [item.id, item]));
  const detailOf = (item: Template): Template => detailed.get(item.id) ?? item;

  const picks = pickedRaw.map(detailOf);
  const lead = picks[0] ?? null;
  const supporting = picks.slice(1, 5);

  const fresh = freshRaw.map(detailOf);

  const spotlight =
    picks.find((item) => item.id !== lead?.id && item.app === "alight-motion") ??
    picks[1] ??
    null;

  const capcutSamples = capcutRaw.map(detailOf);
  const alightSamples = alightRaw.map(detailOf);

  const tickerTitles = Array.from(
    new Set([...picks.map((item) => item.title), ...fresh.slice(0, 4).map((item) => item.title)]),
  ).slice(0, 10);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE.brand,
    alternateName: SITE.name,
    url: "/",
    description: SITE.description,
    author: { "@type": "Person", name: SITE.developer },
    potentialAction: {
      "@type": "SearchAction",
      target: "/explore?q={search_term_string}",
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(jsonLd) }}
      />

      <Hero
        hero={hero ? detailOf(hero) : null}
        capcutCount={stats.capcut}
        alightCount={stats.alightMotion}
        recordCount={stats.total}
        upstreamTotal={dataset.meta.upstreamTotal}
      />

      <TitleTicker titles={tickerTitles} label="Pilihan editor di indeks" />

      {/* ------------------------------------------------------------- picks */}
      <section id="picks" className="shell mt-16 scroll-mt-24 sm:mt-20">
        <SectionHeading
          index="01"
          title="Pilihan editor"
          description="Daftar pendek yang benar-benar dibuka tim redaksi. Semua kartu di bawah ini record asli dari indeks publik — putar preview-nya, cek jumlah slot, lalu buka sumbernya."
          href="/explore"
          hrefLabel="Seluruh katalog"
        />

        <div className="mt-6 grid gap-5 lg:grid-cols-12">
          {lead ? (
            <div className="flex lg:col-span-7">
              <FeaturedCard template={lead} className="w-full" />
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:col-span-5">
            {supporting.map((template) => (
              <TemplateCard key={template.id} template={template} />
            ))}
          </div>
        </div>

        <div className="mt-5 grid gap-4 rounded-2xl border border-line bg-accent/5 p-5 sm:grid-cols-[1fr_auto] sm:items-center">
          <p className="max-w-2xl font-display text-lg leading-tight sm:text-xl">
            {formatCount(stats.total)} record terindeks. Nggak ada yang dikarang — semua field
            bisa dilacak ke sumbernya.
          </p>
          <div className="flex flex-wrap gap-3">
            <ActionLink href="/explore?sort=slots-desc" variant="paper">
              Slot foto terbanyak
            </ActionLink>
            <ActionLink href="/explore?ratio=1%3A1" variant="primary">
              Proyek 1:1
              <ArrowUpRight className="h-4 w-4" strokeWidth={3} />
            </ActionLink>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- fresh */}
      <section className="shell mt-20">
        <SectionHeading
          index="02"
          title="Baru di indeks"
          description="Record terbaru yang tertangkap di snapshot sekarang, urut sesuai sumber. Sumbernya nggak menerbitkan tanggal publikasi, jadi ini urutan penangkapan — bukan ranking “trending”."
          href="/explore"
          hrefLabel="Buka katalog"
        />
        <div
          data-stagger
          className="mt-6 grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4"
        >
          {fresh.map((template, index) => (
            <TemplateCard key={template.id} template={template} priority={index < 2} />
          ))}
        </div>
      </section>

      {/* --------------------------------------------------------- spotlight */}
      {spotlight ? (
        <SpotlightBand
          template={spotlight}
          note={editorial.spotlightNote}
          updatedAt={editorial.updatedAt}
        />
      ) : null}

      {/* ------------------------------------------------------- collections */}
      <section className="shell mt-20">
        <SectionHeading
          index="03"
          title="Pilih aplikasimu"
          description="Dua ekosistem, dua alur kerja. Kedua koleksi pakai model metadata yang sama, jadi filter dan preview-nya berperilaku identik."
        />
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <AppPanel app="capcut" count={stats.capcut} samples={capcutSamples} />
          <AppPanel app="alight-motion" count={stats.alightMotion} samples={alightSamples} />
        </div>
      </section>

      <HowItWorks />

      {/* ---------------------------------------------------------- provenance */}
      <section className="shell mt-20">
        <div className="rounded-xl border border-line bg-paper shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper-dim px-5 py-3">
            <p className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em]">
              <Database className="h-3.5 w-3.5" strokeWidth={2.8} />
              Asal data
            </p>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-paper/60">
              Mode: {dataset.meta.mode}
            </p>
          </div>
          <div className="grid gap-5 p-5 sm:grid-cols-2 lg:grid-cols-4">
            <Provenance label="Record terindeks" value={formatCount(stats.total)} />
            <Provenance
              label="Katalog sumber"
              value={dataset.meta.upstreamTotal === null ? "—" : formatCount(dataset.meta.upstreamTotal)}
            />
            <Provenance
              label="Record detail"
              value={`${dataset.meta.detailCount} synced`}
            />
            <Provenance
              label="Snapshot"
              value={
                dataset.meta.capturedAt
                  ? new Date(dataset.meta.capturedAt).toISOString().slice(0, 10)
                  : "—"
              }
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
            <p className="max-w-xl text-sm leading-relaxed text-ink-mute">
              Cover, preview, dan link sumber selalu menunjuk ke indeks template aslinya.
              {dataset.meta.notice ?? "Data snapshot diambil langsung dari API publik."}
            </p>
            <Link
              href={SITE.repo}
              target="_blank"
              rel="noreferrer noopener"
              className="btn btn-paper"
            >
              <Github className="h-4 w-4" strokeWidth={2.6} />
              Cara kerja datanya
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Provenance({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-l border-line pl-3">
      <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-mute">{label}</p>
      <p className="mt-1 font-display text-2xl leading-none">{value}</p>
    </div>
  );
}
