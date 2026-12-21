"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Link2, Menu, Search, X } from "lucide-react";

import { Logo } from "@/components/site/logo";
import { SearchDialog } from "@/components/search/search-dialog";
import { cn } from "@/lib/cn";
import { APP_META, NAV } from "@/lib/site";

export function SiteHeader({ recordCount }: { recordCount: number }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable === true;

      if ((event.key === "k" || event.key === "K") && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:border focus:border-ink focus:bg-yellow focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:uppercase"
      >
        Lompat ke konten
      </a>

      <header className="sticky top-0 z-50 border-b border-line bg-paper/95 backdrop-blur">
        <div className="shell flex h-16 items-center justify-between gap-4">
          <Logo />

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Navigasi utama">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                data-active={isActive(item.href)}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={cn(
                  "rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors",
                  isActive(item.href)
                    ? "bg-paper-dim text-ink"
                    : "text-ink-mute hover:bg-paper-dim hover:text-ink",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <span className="hidden rounded-xl border border-line bg-blue px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] xl:inline-block">
              {recordCount} records
            </span>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="group hidden h-10 items-center gap-2 rounded-xl border border-line bg-paper px-3 shadow-punch transition-[transform,box-shadow] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-card active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:flex"
              aria-label="Buka pencarian"
            >
              <Search className="h-4 w-4" strokeWidth={2.6} />
              <span className="font-mono text-[10px] uppercase tracking-[0.18em]">Cari</span>
              <kbd className="border border-ink bg-paper-dim px-1 font-mono text-[10px] leading-4">
                /
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="grid h-9 w-9 place-items-center rounded-full border border-line bg-paper-dim text-ink sm:hidden"
              aria-label="Buka pencarian"
            >
              <Search className="h-4 w-4" strokeWidth={2.6} />
            </button>

            <Link
              href="/from-link"
              className="hidden h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-[12.5px] font-semibold text-paper transition-colors hover:bg-ink-soft sm:inline-flex"
            >
              <Link2 className="h-3.5 w-3.5" strokeWidth={2.4} />
              Bikin dari link
            </Link>

            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              className="grid h-9 w-9 place-items-center rounded-full border border-line bg-paper-dim lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
            >
              {menuOpen ? (
                <X className="h-5 w-5" strokeWidth={3} />
              ) : (
                <Menu className="h-5 w-5" strokeWidth={3} />
              )}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <div
            id="mobile-menu"
            className="fixed inset-x-0 bottom-0 top-16 z-40 overflow-y-auto border-t border-line bg-paper lg:hidden"
          >
            <div className="shell flex min-h-full flex-col py-6">
              <nav aria-label="Menu seluler" className="divide-y divide-line border-y border-line">
                {NAV.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center justify-between py-4"
                  >
                    <span className="text-[15px] font-semibold">{item.label}</span>
                    <ArrowUpRight className="h-4 w-4 text-ink-mute" strokeWidth={2.4} />
                  </Link>
                ))}
              </nav>

              <div className="mt-6 grid grid-cols-2 gap-3">
                {Object.values(APP_META).map((app) => (
                  <Link
                    key={app.id}
                    href={app.href}
                    className={cn(
                      "rounded-xl border border-line p-4 shadow-card",
                      app.accent === "blue" ? "bg-blue" : "bg-coral",
                    )}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-mute">
                      Collection
                    </p>
                    <p className="mt-2 text-[15px] font-bold leading-none">{app.name}</p>
                  </Link>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setSearchOpen(true);
                }}
                className="btn btn-primary mt-4 h-12 w-full"
              >
                <Search className="h-4 w-4" strokeWidth={3} />
                Cari template
              </button>

              <p className="mt-auto pt-8 text-[11px] text-ink-mute">
                {recordCount} record terindeks · Persona Template
              </p>
            </div>
          </div>
        ) : null}
      </header>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
