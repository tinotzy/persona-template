"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/cn";

const TABS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/templates", label: "Templates" },
  { href: "/admin/import", label: "Import" },
];

export function DeskNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin sections" className="flex gap-1">
      {TABS.map((tab) => {
        const active = tab.href === "/admin" ? pathname === "/admin" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "border-x-2 border-t-2 border-paper/25 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.16em] transition-colors",
              active
                ? "border-paper bg-yellow text-ink"
                : "text-paper/60 hover:text-paper",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
