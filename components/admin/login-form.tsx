"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2, LogIn } from "lucide-react";

export function LoginForm({ nextPath, disabled }: { nextPath: string; disabled: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;
    setStatus("loading");
    setMessage(null);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json().catch(() => null)) as
        | { message?: string }
        | null;

      if (!response.ok) {
        setStatus("error");
        setMessage(data?.message ?? "Sign in failed. Check the password and try again.");
        return;
      }

      setStatus("idle");
      router.replace(nextPath.startsWith("/admin") ? nextPath : "/admin");
      router.refresh();
    } catch {
      setStatus("error");
      setMessage("The sign-in request could not be sent. Try again.");
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="admin-password"
          className="eyebrow mb-2 block text-ink-mute"
        >
          Admin password
        </label>
        <input
          id="admin-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={disabled}
          autoComplete="current-password"
          required
          className="field"
          placeholder="••••••••••••"
        />
      </div>

      {message ? (
        <p className="flex items-start gap-2 rounded-xl border border-line bg-coral/40 px-3 py-2 text-xs">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={3} />
          {message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={disabled || status === "loading" || password.length === 0}
        className="btn btn-primary w-full"
      >
        {status === "loading" ? (
          <Loader2 className="h-4 w-4 animate-spin" strokeWidth={3} />
        ) : (
          <LogIn className="h-4 w-4" strokeWidth={2.8} />
        )}
        {status === "loading" ? "Checking" : "Unlock the desk"}
      </button>
    </form>
  );
}
