import { NextResponse } from "next/server";

import { consumeAttempt, resetAttempts } from "@/lib/auth/rate-limit";
import {
  SESSION_COOKIE,
  adminPassword,
  createSessionToken,
  isAdminConfigured,
  sessionCookieOptions,
  sessionSecret,
  verifyPassword,
} from "@/lib/auth/session";

export const dynamic = "force-dynamic";

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim();
  return ip || request.headers.get("x-real-ip") || "unknown";
}

export async function POST(request: Request) {
  if (!isAdminConfigured()) {
    return NextResponse.json(
      {
        error: "admin_not_configured",
        message:
          "Admin access is disabled because ADMIN_PASSWORD and ADMIN_SESSION_SECRET are not set on this deployment.",
      },
      { status: 503 },
    );
  }

  const key = clientKey(request);
  const attempt = consumeAttempt(key);
  if (!attempt.allowed) {
    return NextResponse.json(
      {
        error: "rate_limited",
        message: "Kebanyakan percobaan. Tunggu beberapa menit lalu coba lagi.",
      },
      { status: 429, headers: { "retry-after": String(attempt.retryAfter) } },
    );
  }

  let payload: unknown = null;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "invalid_body", message: "Butuh body JSON dengan field password." },
      { status: 400 },
    );
  }

  const password =
    payload && typeof payload === "object" && "password" in payload
      ? (payload as { password?: unknown }).password
      : undefined;

  if (typeof password !== "string" || password.length === 0) {
    return NextResponse.json(
      { error: "invalid_body", message: "Password-nya wajib diisi." },
      { status: 400 },
    );
  }

  const expected = adminPassword();
  const secret = sessionSecret();
  if (!expected || !secret) {
    return NextResponse.json(
      { error: "admin_not_configured", message: "Kredensial admin belum lengkap." },
      { status: 503 },
    );
  }

  const valid = await verifyPassword(password, expected);
  if (!valid) {
    return NextResponse.json(
      { error: "invalid_credentials", message: "Kata sandinya nggak cocok." },
      { status: 401 },
    );
  }

  const token = await createSessionToken(secret);
  resetAttempts(key);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return response;
}
