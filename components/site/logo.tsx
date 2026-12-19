import Link from "next/link";

import { cn } from "@/lib/cn";
import { SITE } from "@/lib/site";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid h-10 w-10 shrink-0 place-items-center border-[3px] border-ink bg-yellow shadow-punch",
        className,
      )}
    >
      <span className="font-display text-[15px] leading-none tracking-tighter">PT</span>
      <span className="absolute -right-[6px] -top-[6px] h-2 w-2 border-2 border-ink bg-coral" />
    </span>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label={`${SITE.brand} — home`}
      className={cn("group flex items-center gap-3", className)}
    >
      <LogoMark className="transition-transform duration-200 ease-[cubic-bezier(0.2,0.9,0.2,1)] group-hover:-rotate-6" />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[17px] tracking-tight">PERSONA</span>
        <span className="font-mono text-[10px] uppercase tracking-[0.34em] text-ink-mute">
          Template
        </span>
      </span>
    </Link>
  );
}
