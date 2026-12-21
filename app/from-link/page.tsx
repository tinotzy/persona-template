import type { Metadata } from "next";
import { CircleAlert, FileVideo, Layers, Link2 } from "lucide-react";

import { CollectionHeader } from "@/components/catalog/collection-header";
import { LinkImporter } from "@/components/link/link-importer";

export const metadata: Metadata = {
  title: "Bikin dari link",
  description:
    "Tempel link CapCut, Alight Motion, TikTok, atau YouTube dan Persona Template membaca metadata publik halamannya, menyusun draft, lalu membuka workbench supaya kamu bisa memasukkan fotomu sendiri.",
  alternates: { canonical: "/from-link" },
};

const STEPS = [
  {
    icon: Link2,
    title: "Tempel link-nya",
    body: "Link share CapCut, link preset Alight Motion, atau video TikTok / YouTube yang caption-nya menyebut sebuah template.",
  },
  {
    icon: FileVideo,
    title: "Kami baca yang publik",
    body: "Judul, cover, preview MP4, durasi, dan dimensi kalau halamannya mempublikasikan. Yang nggak ada dibiarkan kosong, bukan ditebak.",
  },
  {
    icon: Layers,
    title: "Selesaikan di workbench",
    body: "Atur jumlah slot dan durasi, masukkan fotomu, pilih preset dari render engine kami, lalu export klipnya di perangkatmu.",
  },
];

export default function FromLinkPage() {
  return (
    <>
      <CollectionHeader
        eyebrow="Dari link"
        title="Ubah link template jadi draft"
        description="Tempel link CapCut atau Alight Motion — atau video TikTok / YouTube yang menyebut salah satunya — lalu Persona Template menyusun draft dari metadata publik halaman itu, dan langsung membuka workbench yang sama dengan katalog."
        accent="blue"
        facts={[
          { label: "Sumber", value: "CapCut · AM · TikTok · YT" },
          { label: "Dibaca", value: "OG · JSON-LD · oEmbed" },
          { label: "Nggak pernah", value: "Data gerak karangan" },
          { label: "Export", value: "Di perangkat" },
        ]}
      />

      <div className="shell mt-8 grid gap-6 pb-12 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <LinkImporter />
        </div>

        <aside className="space-y-4">
          <div className="rounded-xl border border-line bg-paper shadow-card">
            <div className="border-b border-line bg-paper-dim px-3 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-mute">
                Cara kerjanya
              </p>
            </div>
            <ol className="divide-y divide-line">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-2.5 px-3 py-2.5">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-accent/10 text-[11px] font-bold text-accent">
                    {index + 1}
                  </span>
                  <div>
                    <p className="flex items-center gap-1.5 text-[12px] font-semibold">
                      <step.icon className="h-3.5 w-3.5 text-accent" strokeWidth={2.4} />
                      {step.title}
                    </p>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-ink-mute">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-xl border border-line bg-coral/60 px-3.5 py-3">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
              <CircleAlert className="h-3.5 w-3.5" strokeWidth={2.4} />
              Sampai mana batasnya
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-soft">
              Link cuma memberi metadata, bukan file project-nya. Keyframe dan transisi asli
              template nggak dipublikasikan CapCut atau Alight Motion, jadi klip hasil export pakai
              preset render engine Persona sesuai slot, rasio, dan durasi pilihanmu. Link sumbernya
              tetap satu klik kalau kamu butuh render aslinya.
            </p>
          </div>

          <div className="rounded-xl border border-line bg-paper px-3 py-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-ink-mute">
              Privasi
            </p>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink-mute">
              Server cuma mengambil halaman publik yang kamu tempel — tanpa cookie, tanpa alamat
              privat, hanya port standar. Fotomu nggak pernah keluar dari browser.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
