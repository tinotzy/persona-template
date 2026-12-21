import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";

import { TemplateControls } from "@/components/admin/template-controls";
import { CoverImage } from "@/components/templates/cover-image";
import { getAdminCatalog, getDataset } from "@/lib/data/dataset";
import { storeDescription } from "@/lib/data/overrides";
import { firstParam, type SearchParamsRecord } from "@/lib/data/pages";
import { formatCount } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kelola template",
  robots: { index: false, follow: false },
};

const PAGE_SIZE = 25;

export default async function AdminTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<SearchParamsRecord>;
}) {
  const params = await searchParams;
  const term = (firstParam(params.q) ?? "").trim();
  const requestedPage = Math.max(1, Math.trunc(Number(firstParam(params.page) ?? 1)) || 1);

  const [catalog, dataset] = await Promise.all([getAdminCatalog(), getDataset()]);
  const store = storeDescription();
  const hiddenSet = new Set(dataset.overrides.hiddenIds);

  const needle = term.toLowerCase();
  const filtered = needle
    ? catalog.filter(
        (template) =>
          template.title.toLowerCase().includes(needle) ||
          template.id === needle ||
          (template.creatorHandle ?? "").toLowerCase().includes(needle) ||
          (template.creatorName ?? "").toLowerCase().includes(needle),
      )
    : catalog;

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const pageHref = (target: number) => {
    const query = new URLSearchParams();
    if (term) query.set("q", term);
    if (target > 1) query.set("page", String(target));
    const suffix = query.toString();
    return `/admin/templates${suffix ? `?${suffix}` : ""}`;
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-ink-mute">Template</p>
          <h1 className="mt-2 text-display-sm">Manajer katalog</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-mute">
            Tandai record jadi pilihan editor, sembunyikan dari katalog publik, atau cari
            berdasarkan judul, id, atau kreator. {store.writable ? "" : "Perubahan butuh penyimpanan yang bisa ditulis."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="tag">{formatCount(catalog.length)} total</span>
          <span className="tag">{formatCount(dataset.templates.filter((t) => t.featured).length)} pilihan</span>
          <span className="tag">{formatCount(hiddenSet.size)} disembunyikan</span>
        </div>
      </header>

      <form method="get" className="flex flex-wrap gap-2 rounded-xl border border-line bg-paper p-3 shadow-card">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
            strokeWidth={2.8}
          />
          <input
            type="search"
            name="q"
            defaultValue={term}
            placeholder="CARI JUDUL, ID, ATAU KREATOR"
            aria-label="Cari template"
            className="field pl-10"
          />
        </div>
        <button type="submit" className="btn btn-primary h-11">
          Cari
        </button>
        {term ? (
          <Link href="/admin/templates" className="btn btn-ghost h-11">
            Bersihkan
          </Link>
        ) : null}
      </form>

      <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-mute">
        {filtered.length === 0
          ? "Nggak ada record yang cocok"
          : `Menampilkan ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, filtered.length)} dari ${filtered.length}`}
      </p>

      <ul className="divide-y divide-line rounded-xl border border-line bg-paper shadow-card">
        {rows.map((template) => {
          const hidden = hiddenSet.has(template.id);
          return (
            <li
              key={template.id}
              className={`flex flex-wrap items-center gap-3 p-3 sm:flex-nowrap ${hidden ? "bg-paper-dim/70" : ""}`}
            >
              <span className="relative block h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line bg-paper-dim">
                <CoverImage
                  src={template.coverUrl}
                  alt=""
                  appLabel={template.appLabel}
                  className="h-full w-full object-cover"
                />
              </span>

              <div className="min-w-0 flex-1">
                <Link
                  href={`/t/${template.id}`}
                  className="block truncate font-sans text-[13px] font-semibold hover:underline"
                >
                  {template.title}
                </Link>
                <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.12em] text-ink-mute">
                  #{template.id} · {template.appLabel} · {template.ratio ?? "rasio n/a"} ·{" "}
                  {template.slots === null ? "slot n/a" : `${template.slots} slot`}
                  {template.creatorHandle ? ` · @${template.creatorHandle}` : ""}
                </p>
              </div>

              <TemplateControls
                id={template.id}
                featured={template.featured}
                hidden={hidden}
                writable={store.writable}
              />
            </li>
          );
        })}
      </ul>

      {filtered.length === 0 ? (
        <p className="rounded-xl border border-line bg-paper p-6 text-sm text-ink-mute">
          Nggak ada yang cocok dengan “{term}”. Coba id template (misalnya 166) atau
          handle kreator.
        </p>
      ) : null}

      {pageCount > 1 ? (
        <nav aria-label="Navigasi halaman" className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {page > 1 ? (
              <Link href={pageHref(page - 1)} className="btn btn-paper h-10">
                Sebelumnya
              </Link>
            ) : null}
            {page < pageCount ? (
              <Link href={pageHref(page + 1)} className="btn btn-paper h-10">
                Berikutnya
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={3} />
              </Link>
            ) : null}
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-mute">
            Halaman {page} / {pageCount}
          </p>
        </nav>
      ) : null}
    </div>
  );
}
