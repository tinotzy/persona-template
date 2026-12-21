import { redirect } from "next/navigation";

import { DeskNav } from "@/components/admin/desk-nav";
import { LogoutButton } from "@/components/admin/logout-button";
import { getAdminSession } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function AdminDeskLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getAdminSession();
  if (!session) redirect("/admin/login");

  const expires = new Date(session.exp * 1000);

  return (
    <div className="bg-paper-dim/40 pb-16">
      <div className="border-b border-line bg-paper">
        <div className="shell flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex items-center gap-3">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink font-display text-xs text-paper">
              PT
            </span>
            <div className="leading-none">
              <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-ink-mute">
                Persona Template
              </p>
              <p className="mt-1 font-display text-sm uppercase">Meja admin</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.14em] text-ink-mute sm:inline">
              Sesi berakhir {expires.toISOString().slice(11, 16)} UTC
            </span>
            <LogoutButton />
          </div>
        </div>
        <div className="shell">
          <DeskNav />
        </div>
      </div>
      <div className="shell py-8">{children}</div>
    </div>
  );
}
