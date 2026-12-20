interface TitleTickerProps {
  titles: string[];
  label?: string;
}

export function TitleTicker({ titles, label = "Di indeks" }: TitleTickerProps) {
  if (titles.length === 0) return null;
  const doubled = [...titles, ...titles];

  return (
    <section
      aria-label={label}
      className="overflow-hidden border-y border-line bg-paper py-3 text-ink-mute"
    >
      <div className="marquee-mask">
        <div className="marquee-track gap-0">
          {doubled.map((title, index) => (
            <span
              key={`${title}-${index}`}
              className="flex shrink-0 items-center gap-4 pr-4 text-[12px] font-medium"
            >
              <span className="text-accent" aria-hidden="true">
                ✦
              </span>
              <span className="max-w-[42ch] truncate">{title}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
