/**
 * Best-effort, per-instance rate limiting for the admin login endpoint.
 *
 * Serverless instances are isolated, so this is a speed bump rather than a
 * global quota — it is paired with a strong password requirement and short
 * sessions. Documented limitation, not a substitute for real infrastructure.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export function consumeAttempt(key: string): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfter: 0 };
  }

  existing.count += 1;
  if (existing.count > MAX_ATTEMPTS) {
    return { allowed: false, retryAfter: Math.ceil((existing.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfter: 0 };
}

export function resetAttempts(key: string): void {
  buckets.delete(key);
}
