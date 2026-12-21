import type { Metadata } from "next";
import { AlertTriangle, Terminal } from "lucide-react";

import { ImportForm } from "@/components/admin/import-form";
import { getDataset } from "@/lib/data/dataset";
import { storeDescription } from "@/lib/data/overrides";
import { formatCount } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Impor katalog",
  robots: { index: false, follow: false },
};

export default async function AdminImportPage() {
  const [dataset, store] = await Promise.all([getDataset(), Promise.resolve(storeDescription())]);
  const writable = store.writable;

  return (
    <div className="space-y-5">
      <header>
        <p className="eyebrow text-ink-mute">Impor</p>
        <h1 className="mt-2 text-display-sm">Isi katalog</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-mute">
          Tempel keluaran <code className="font-mono">tools/scraper.js</code> — array
          templates, peta details, atau dokumen gabungan{" "}
          <code className="font-mono">{`{ templates, details }`}</code>. Setiap record
          divalidasi dulu sebelum disimpan.
        </p>
      </header>

      <div className="grid gap-5 lg:grid-cols-12">
        <section className="rounded-xl border border-line bg-paper p-4 shadow-card lg:col-span-7">
          <ImportForm writable={writable} />
        </section>

        <aside className="space-y-4 lg:col-span-5">
          <div className="rounded-xl border border-line bg-paper p-4 shadow-card">
            <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-mute">
              <Terminal className="h-3.5 w-3.5" strokeWidth={2.8} />
              Scrape &amp; impor
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-paper-dim p-3 font-mono text-[10px] leading-relaxed text-ink-soft">
{`# Templary (tools/scraper.js)
node tools/scraper.js > hasil.json
npm run import:templary -- hasil.json

# atau hasil scrape lama
npm run import:scrape -- output`}
            </pre>
            <p className="mt-3 text-xs leading-relaxed text-ink-mute">
              Importer menerima artefak scrape mentah, menormalkannya, lalu menulis
              snapshot yang dibaca situs saat build dan saat request.
            </p>
          </div>

          <div className="rounded-xl border border-line bg-paper p-4 shadow-card">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-mute">
              Dataset aktif
            </p>
            <dl className="mt-3 space-y-1.5 font-mono text-[10px] uppercase tracking-[0.08em]">
              <div className="flex justify-between gap-3 border-b border-ink/15 pb-1.5">
                <dt className="text-ink-mute">Mode</dt>
                <dd>{dataset.meta.mode}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-ink/15 pb-1.5">
                <dt className="text-ink-mute">Record</dt>
                <dd>{formatCount(dataset.meta.recordCount)}</dd>
              </div>
              <div className="flex justify-between gap-3 border-b border-ink/15 pb-1.5">
                <dt className="text-ink-mute">Payload detail</dt>
                <dd>{formatCount(dataset.meta.detailCount)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-mute">Penyimpanan</dt>
                <dd>{store.kind}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl border border-line bg-coral/40 p-4">
            <p className="flex items-start gap-2 text-xs leading-relaxed">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={3} />
              Impor mengganti dataset aktif untuk seluruh situs. Simpan JSON mentahnya
              di version control kalau butuh jalur rollback.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
