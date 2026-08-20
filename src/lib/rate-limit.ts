const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000; // jendela hitung percobaan gagal
const LOCK_MS = 15 * 60 * 1000; // durasi kunci setelah melebihi batas

type Entry = { count: number; firstAttemptAt: number; lockedUntil?: number };

const attempts = new Map<string, Entry>();

export function checkLoginLock(key: string): { locked: boolean; retryAfterMs?: number } {
  const entry = attempts.get(key);
  if (!entry?.lockedUntil) return { locked: false };
  const remaining = entry.lockedUntil - Date.now();
  if (remaining <= 0) return { locked: false };
  return { locked: true, retryAfterMs: remaining };
}

export function recordLoginFailure(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || now - entry.firstAttemptAt > WINDOW_MS) {
    attempts.set(key, { count: 1, firstAttemptAt: now });
    return;
  }
  entry.count += 1;
  if (entry.count >= MAX_ATTEMPTS) {
    entry.lockedUntil = now + LOCK_MS;
  }
  attempts.set(key, entry);
}

export function clearLoginFailures(key: string) {
  attempts.delete(key);
}
