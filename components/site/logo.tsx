import Link from "next/link";

import { cn } from "@/lib/cn";
import { SITE } from "@/lib/site";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink text-paper",
        className,
      )}
    >
      <span className="text-[14px] font-extrabold leading-none tracking-tight">P</span>
      <span className="absolute -right-[3px] -top-[3px] h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-paper" />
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
      <LogoMark className="transition-transform duration-200 ease-out group-hover:-rotate-3" />
      <span className="flex flex-col leading-none">
        <span className="text-[16px] font-extrabold tracking-[-0.02em]">Persona</span>
        <span className="mt-0.5 text-[10px] font-medium tracking-[0.16em] text-ink-mute">
          TEMPLATE
        </span>
      </span>
    </Link>
  );
}
