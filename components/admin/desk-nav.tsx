"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";

const TABS = [
  { href: "/admin", label: "Ringkasan" },
  { href: "/admin/templates", label: "Template" },
  { href: "/admin/import", label: "Impor" },
];

export function DeskNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Bagian admin" className="flex gap-1">
      {TABS.map((tab) => {
        const active = tab.href === "/admin" ? pathname === "/admin" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-t-lg border border-b-0 border-line px-3 py-2 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors",
              active
                ? "bg-ink text-paper"
                : "bg-paper text-ink-mute hover:text-ink",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
