interface TitleTickerProps {
  titles: string[];
  label?: string;
}

export function TitleTicker({ titles, label = "In the index" }: TitleTickerProps) {
  if (titles.length === 0) return null;
  const doubled = [...titles, ...titles];

  return (
    <section
      aria-label={label}
      className="overflow-hidden border-b-[3px] border-ink bg-ink py-3 text-paper"
    >
      <div className="marquee-mask">
        <div className="marquee-track gap-0">
          {doubled.map((title, index) => (
            <span
              key={`${title}-${index}`}
              className="flex shrink-0 items-center gap-4 pr-4 font-mono text-[11px] uppercase tracking-[0.16em]"
            >
              <span className="text-yellow" aria-hidden="true">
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
