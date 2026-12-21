import "server-only";

import { cookies } from "next/headers";

import {
  SESSION_COOKIE,
  sessionSecret,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/auth/session";

/** Reads and verifies the admin session cookie on the server. */
export async function getAdminSession(): Promise<SessionPayload | null> {
  const secret = sessionSecret();
  if (!secret) return null;

  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  return verifySessionToken(token, secret);
}
