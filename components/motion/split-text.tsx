import { cn } from "@/lib/cn";

/**
 * Wraps every word in an overflow-hidden mask so GSAP can slide words up into
 * place. Rendered on the server; the animation lives in MotionProvider.
 */
export function SplitText({
  text,
  className,
  lineClassName,
}: {
  text: string;
  className?: string;
  lineClassName?: string;
}) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span data-split className={cn("block", className)}>
      {words.map((word, index) => (
        <span
          key={`${word}-${index}`}
          className={cn("inline-block overflow-hidden pb-[0.14em] align-bottom", lineClassName)}
        >
          <span data-word className="inline-block">
            {word}
          </span>
          {index < words.length - 1 ? <span aria-hidden="true">&nbsp;</span> : null}
        </span>
      ))}
    </span>
  );
}
