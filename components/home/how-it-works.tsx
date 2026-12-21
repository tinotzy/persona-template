const STEPS = [
  {
    index: "01",
    title: "Cari bingkainya",
    body: "Filter berdasarkan aplikasi, rasio, jumlah slot foto, dan durasi. Semua nilai diambil dari record publik, jadi yang lo lihat itu isi project aslinya.",
  },
  {
    index: "02",
    title: "Cek preview-nya",
    body: "Preview MP4-nya muter langsung, muted. Sampul dan preview di-stream dari indeks sumber — nggak ada yang dirender ulang atau dipalsukan.",
  },
  {
    index: "03",
    title: "Buka sumbernya",
    body: "Persona Template cuma mengindeks template, bukan meng-host ulang. Buka halaman aslinya buat pakai project-nya dan kredit kreatornya.",
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="shell mt-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="how-heading" className="text-display-md">
          Cara kerja indeks
        </h2>
        <p className="max-w-sm text-[12px] leading-relaxed text-ink-mute">
          Cuma buat nemu. Kredit tetap milik kreator aslinya.
        </p>
      </div>
      <div className="rule mt-5" />
      <ol className="mt-8 grid gap-5 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li
            key={step.index}
            data-stagger-item
            className={
              "relative rounded-xl border border-line bg-paper p-6 shadow-card " +
              (index === 1 ? "md:translate-y-4" : "")
            }
          >
            <span className="inline-flex h-7 items-center rounded-full bg-accent/10 px-2.5 text-[11px] font-bold text-accent">
              {step.index}
            </span>
            <h3 className="mt-4 text-[17px] font-bold leading-tight">{step.title}</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-mute">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
