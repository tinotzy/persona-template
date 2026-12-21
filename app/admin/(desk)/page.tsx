import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowUpRight,
  Database,
  HardDrive,
  Layers,
  Radio,
  Star,
} from "lucide-react";

import { RefreshButton } from "@/components/admin/refresh-button";
import { getCatalogStats, getDataset } from "@/lib/data/dataset";
import { storeDescription } from "@/lib/data/overrides";
import { formatCount, formatDuration } from "@/lib/format";
import { SITE } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ringkasan admin",
  robots: { index: false, follow: false },
};

export default async function AdminOverviewPage() {
  const [dataset, stats] = await Promise.all([getDataset(), getCatalogStats()]);
  const store = storeDescription();
  const featured = dataset.templates.filter((template) => template.featured);

  const maxRatio = stats.ratios[0]?.count ?? 1;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow text-ink-mute">Ringkasan</p>
          <h1 className="mt-2 text-display-sm">Kendali katalog</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-mute">
            Semua angka di halaman ini dihitung dari record yang benar-benar termuat
            di katalog. Nggak ada yang disimulasikan.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="tag">Mode · {dataset.meta.mode}</span>
          <span className="tag">Penyimpanan · {store.kind}</span>
          {dataset.meta.degraded ? (
          <span className="tag border-coral/60 bg-coral/30 text-ink">Terdegradasi</span>
        ) : null}
        </div>
      </header>

      {dataset.meta.notice ? (
        <p className="rounded-xl border border-line bg-paper-dim px-4 py-3 text-sm text-ink-soft">
          {dataset.meta.notice}
        </p>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Record tampil" value={formatCount(stats.total)} icon={<Layers className="h-3.5 w-3.5" />} />
        <Stat label="CapCut" value={formatCount(stats.capcut)} />
        <Stat label="Alight Motion" value={formatCount(stats.alightMotion)} />
        <Stat
          label="Pilihan editor"
          value={formatCount(stats.featured)}
          icon={<Star className="h-3.5 w-3.5" />}
        />
        <Stat label="Punya preview MP4" value={formatCount(stats.withPreview)} />
        <Stat label="Ada kredit kreator" value={formatCount(stats.withCreator)} />
        <Stat label="Payload detail" value={formatCount(dataset.meta.detailCount)} />
        <Stat
          label="Detail tersinkron"
          value={`${formatCount(stats.detailSynced)}/${formatCount(stats.total)}`}
        />
        <Stat label="Disembunyikan" value={formatCount(dataset.meta.hiddenCount)} />
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="rounded-xl border border-line bg-paper shadow-card lg:col-span-7">
          <div className="flex items-center justify-between border-b border-line bg-paper px-4 py-2.5">
            <h2 className="font-mono text-[10px] uppercase tracking-[0.2em]">
              Sebaran rasio
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-mute">
              {stats.ratios.length} nilai
            </span>
          </div>
          <div className="space-y-2.5 p-4">
            {stats.ratios.slice(0, 8).map((ratio) => (
              <div key={ratio.value} className="flex items-center gap-3">
                <span className="w-20 shrink-0 font-mono text-[10px] uppercase tracking-[0.1em]">
                  {ratio.value}
                </span>
                <span className="h-4 flex-1 rounded-xl border border-line bg-paper-dim">
                  <span
                    className="block h-full bg-ink"
                    style={{ width: `${Math.max(4, (ratio.count / maxRatio) * 100)}%` }}
                  />
                </span>
                <span className="w-9 shrink-0 text-right font-mono text-[10px] text-ink-mute">
                  {ratio.count}
                </span>
              </div>
            ))}
            {stats.ratios.length === 0 ? (
              <p className="text-sm text-ink-mute">Record yang sekarang nggak mencantumkan rasio.</p>
            ) : null}
          </div>
          <div className="grid grid-cols-2 divide-x divide-line border-t border-line">
            <div className="p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-mute">
                Sebaran slot
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[10px] uppercase tracking-[0.08em]">
                {stats.slots.slice(0, 5).map((slot) => (
                  <li key={slot.value} className="flex justify-between gap-2">
                    <span>{slot.value === "unknown" ? "tidak diketahui" : `${slot.value} slot`}</span>
                    <span className="text-ink-mute">{slot.count}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="p-4">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-mute">
                Sebaran durasi
              </p>
              <ul className="mt-2 space-y-1 font-mono text-[10px] uppercase tracking-[0.08em]">
                {stats.durations.slice(0, 5).map((duration) => (
                  <li key={duration.value} className="flex justify-between gap-2">
                    <span>
                      {duration.value === "unknown" ? "tidak diketahui" : duration.value}
                    </span>
                    <span className="text-ink-mute">{duration.count}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-ink-mute">
                Rata-rata durasi {stats.avgDuration ? formatDuration(stats.avgDuration) : "—"}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-line bg-paper shadow-card">
            <div className="flex items-center justify-between border-b border-line bg-paper-dim px-4 py-2.5 text-ink-soft">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.2em]">Sumber data</h2>
              <Radio className="h-3.5 w-3.5" strokeWidth={2.8} />
            </div>
            <dl className="divide-y divide-line px-4 py-2 font-mono text-[10px] uppercase tracking-[0.08em]">
              <Row label="Dikonfigurasi" value={dataset.meta.configuredMode} />
              <Row label="Aktif" value={dataset.meta.mode} />
              <Row label="Sumber" value={new URL(dataset.meta.upstream).host} />
              <Row label="Ditangkap" value={dataset.meta.capturedAt?.slice(0, 19).replace("T", " ") ?? "—"} />
              <Row label="Total sumber" value={dataset.meta.upstreamTotal ? String(dataset.meta.upstreamTotal) : "—"} />
              <Row label="Record bawaan" value={String(dataset.meta.bundledCount)} />
            </dl>
          </div>

          <div className="rounded-xl border border-line bg-paper shadow-card">
            <div className="flex items-center justify-between border-b border-line bg-paper-dim px-4 py-2.5">
              <h2 className="font-mono text-[10px] uppercase tracking-[0.2em]">Penyimpanan override</h2>
              <HardDrive className="h-3.5 w-3.5" strokeWidth={2.8} />
            </div>
            <div className="p-4">
              <p className="text-sm leading-relaxed text-ink-mute">{store.detail}</p>
              <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em]">
                Bisa ditulis: {store.writable ? "ya" : "tidak"} · diperbarui{" "}
                {dataset.overrides.updatedAt?.slice(0, 19).replace("T", " ") ?? "belum pernah"}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-paper p-4 shadow-card">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-mute">
              Aksi cepat
            </p>
            <div className="mt-3 flex flex-wrap items-start gap-2">
              <RefreshButton />
              <Link href="/admin/templates" className="btn btn-paper">
                Kelola template
              </Link>
              <Link href="/admin/import" className="btn btn-accent">
                Impor katalog
              </Link>
              <a
                href={SITE.repo}
                target="_blank"
                rel="noreferrer noopener"
                className="btn btn-ghost"
              >
                <Database className="h-3.5 w-3.5" strokeWidth={2.8} />
                Repo
              </a>
            </div>
          </div>
        </section>
      </div>

      <section className="rounded-xl border border-line bg-paper shadow-card">
        <div className="flex items-center justify-between border-b border-line bg-paper-dim px-4 py-2.5">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.2em]">
            Pilihan editor saat ini
          </h2>
          <span className="font-mono text-[10px] uppercase">{featured.length}</span>
        </div>
        {featured.length === 0 ? (
          <p className="p-4 text-sm text-ink-mute">
            Belum ada yang dipilih. Tandai record di manajer template buat jadi pilihan editor.
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {featured.map((template) => (
              <li key={template.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <Link href={`/t/${template.id}`} className="min-w-0 group">
                  <span className="block truncate font-sans text-[13px] font-semibold group-hover:underline">
                    {template.title}
                  </span>
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-ink-mute">
                    #{template.id} · {template.appLabel} · {template.ratio ?? "rasio n/a"}
                  </span>
                </Link>
                <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={2.8} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  accent = "bg-paper",
  icon,
}: {
  label: string;
  value: string;
  accent?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border border-line ${accent} p-4 shadow-card`}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-ink-mute">{label}</p>
        {icon}
      </div>
      <p className="mt-2 font-display text-2xl leading-none">{value}</p>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-ink-mute">{label}</dt>
      <dd className="truncate font-bold">{value}</dd>
    </div>
  );
}
