import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AlertTriangle, KeyRound, Lock } from "lucide-react";

import { LoginForm } from "@/components/admin/login-form";
import { getAdminSession } from "@/lib/auth/server";
import { isAdminConfigured } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const session = await getAdminSession();
  if (session) redirect("/admin");

  const params = await searchParams;
  const nextPath =
    typeof params.next === "string" && params.next.startsWith("/admin") ? params.next : "/admin";
  const configured = isAdminConfigured();

  return (
    <div className="shell flex min-h-[75vh] items-center py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="rounded-xl border border-line bg-paper shadow-card-lg">
          <div className="flex items-center justify-between gap-3 border-b-[3px] border-ink bg-ink px-5 py-3 text-paper">
            <p className="font-mono text-[10px] uppercase tracking-[0.22em]">Restricted</p>
            <Lock className="h-4 w-4" strokeWidth={2.8} />
          </div>

          <div className="p-6">
            <h1 className="font-display text-2xl leading-none">Admin desk</h1>
            <p className="mt-2 text-sm leading-relaxed text-ink-mute">
              Signed-cookie authentication, 8 hour sessions. The password lives in
              <code className="mx-1 border border-ink bg-paper-dim px-1 py-0.5 font-mono text-[11px]">
                ADMIN_PASSWORD
              </code>
              and tokens are signed with
              <code className="mx-1 border border-ink bg-paper-dim px-1 py-0.5 font-mono text-[11px]">
                ADMIN_SESSION_SECRET
              </code>
              .
            </p>

            {!configured ? (
              <div className="mt-5 flex items-start gap-2 rounded-xl border border-line bg-coral/40 p-3">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={3} />
                <p className="text-xs leading-relaxed">
                  Admin is disabled on this deployment: both environment variables
                  must be set. Nothing is faked — the form stays locked until they
                  exist.
                </p>
              </div>
            ) : null}

            <div className="mt-6">
              <LoginForm nextPath={nextPath} disabled={!configured} />
            </div>

            <p className="mt-5 flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.16em] text-ink-mute">
              <KeyRound className="h-3 w-3" strokeWidth={3} />
              Attempts are rate limited per instance
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
