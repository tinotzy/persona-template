const STEPS = [
  {
    index: "01",
    title: "Find the frame",
    body: "Filter by app, aspect ratio, photo slots and runtime. Every value comes from the published record, so what you see is what the project contains.",
  },
  {
    index: "02",
    title: "Check the preview",
    body: "Play the MP4 preview before you commit. Covers and previews are streamed straight from the source index — nothing is re-rendered or faked.",
  },
  {
    index: "03",
    title: "Open the source",
    body: "Persona Template indexes templates, it does not rehost them. Open the original page to use the project and credit the creator.",
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-heading" className="shell mt-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="how-heading" className="text-display-md uppercase">
          How the index works
        </h2>
        <p className="max-w-sm font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-ink-mute">
          Discovery only. Credit stays with the original creator.
        </p>
      </div>
      <div className="rule mt-5" />
      <ol className="mt-8 grid gap-5 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li
            key={step.index}
            data-stagger-item
            className={
              "relative border-[3px] border-ink bg-paper p-6 shadow-hard-sm " +
              (index === 1 ? "md:translate-y-4" : "")
            }
          >
            <span className="absolute -top-[3px] right-4 border-x-[3px] border-b-[3px] border-ink bg-yellow px-2 pb-1 font-mono text-[10px] tracking-[0.2em]">
              {step.index}
            </span>
            <h3 className="mt-6 font-display text-xl uppercase leading-none">{step.title}</h3>
            <p className="mt-3 text-sm leading-relaxed text-ink-mute">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
