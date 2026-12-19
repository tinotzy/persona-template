"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut } from "lucide-react";

export function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const logout = async () => {
    setLoading(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      router.replace("/admin/login");
      router.refresh();
    }
  };

  return (
    <button
      type="button"
      onClick={logout}
      disabled={loading}
      className="inline-flex items-center gap-2 border-2 border-paper/40 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-paper/80 transition-colors hover:border-paper hover:text-paper"
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={3} />
      ) : (
        <LogOut className="h-3.5 w-3.5" strokeWidth={2.8} />
      )}
      Sign out
    </button>
  );
}
