"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, Search, X } from "lucide-react";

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
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:border-[3px] focus:border-ink focus:bg-yellow focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:uppercase"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-50 border-b-[3px] border-ink bg-paper">
        <div className="shell flex h-[68px] items-center justify-between gap-4">
          <Logo />

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                data-active={isActive(item.href)}
                aria-current={isActive(item.href) ? "page" : undefined}
                className={cn(
                  "underline-link px-3 py-2 font-mono text-[11px] font-bold uppercase tracking-[0.18em] transition-colors",
                  isActive(item.href) ? "text-ink" : "text-ink-mute hover:text-ink",
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <span className="hidden border-2 border-ink bg-blue px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] xl:inline-block">
              {recordCount} records
            </span>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="group hidden h-10 items-center gap-2 border-[3px] border-ink bg-paper px-3 shadow-punch transition-[transform,box-shadow] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-hard-sm active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:flex"
              aria-label="Open search"
            >
              <Search className="h-4 w-4" strokeWidth={2.6} />
              <span className="font-mono text-[10px] uppercase tracking-[0.18em]">Search</span>
              <kbd className="border border-ink bg-paper-dim px-1 font-mono text-[10px] leading-4">
                /
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="grid h-10 w-10 place-items-center border-[3px] border-ink bg-paper sm:hidden"
              aria-label="Open search"
            >
              <Search className="h-4 w-4" strokeWidth={2.6} />
            </button>

            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              className="grid h-10 w-10 place-items-center border-[3px] border-ink bg-yellow lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="mobile-menu"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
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
            className="fixed inset-x-0 bottom-0 top-[68px] z-40 overflow-y-auto border-t-[3px] border-ink bg-paper lg:hidden"
          >
            <div className="shell flex min-h-full flex-col py-6">
              <nav aria-label="Mobile" className="divide-y-[3px] divide-ink border-y-[3px] border-ink">
                {NAV.map((item, index) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center justify-between py-4"
                  >
                    <span className="flex items-baseline gap-3">
                      <span className="font-mono text-[10px] text-ink-mute">
                        0{index + 1}
                      </span>
                      <span className="font-display text-2xl uppercase">{item.label}</span>
                    </span>
                    <ArrowUpRight className="h-5 w-5" strokeWidth={2.6} />
                  </Link>
                ))}
              </nav>

              <div className="mt-6 grid grid-cols-2 gap-3">
                {Object.values(APP_META).map((app) => (
                  <Link
                    key={app.id}
                    href={app.href}
                    className={cn(
                      "border-[3px] border-ink p-4 shadow-hard-sm",
                      app.accent === "blue" ? "bg-blue" : "bg-coral",
                    )}
                  >
                    <p className="font-mono text-[10px] uppercase tracking-[0.16em]">
                      Collection
                    </p>
                    <p className="mt-2 font-display text-lg uppercase leading-none">
                      {app.name}
                    </p>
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
                Search the index
              </button>

              <p className="mt-auto pt-8 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-mute">
                {recordCount} records indexed · Persona Template
              </p>
            </div>
          </div>
        ) : null}
      </header>

      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
