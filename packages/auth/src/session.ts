const MILLISECONDS_PER_HOUR = 3_600_000;

/** Computes an absolute session expiry timestamp from a TTL in hours. */
export function computeSessionExpiry(ttlHours: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + ttlHours * MILLISECONDS_PER_HOUR);
}

/** Computes an absolute password-reset expiry timestamp from a TTL in minutes. */
export function computeResetExpiry(ttlMinutes: number, now: Date = new Date()): Date {
  return new Date(now.getTime() + ttlMinutes * 60_000);
}

export function isExpired(expiresAt: Date, now: Date = new Date()): boolean {
  return expiresAt.getTime() <= now.getTime();
}

/**
 * Sliding-window refresh check. A session that has been idle longer than the
 * refresh interval should have its expiry and `lastUsedAt` extended so active
 * users are not logged out mid-session, while abandoned sessions still lapse.
 */
export function sessionNeedsRefresh(
  lastUsedAt: Date,
  idleRefreshHours: number,
  now: Date = new Date(),
): boolean {
  return now.getTime() - lastUsedAt.getTime() >= idleRefreshHours * MILLISECONDS_PER_HOUR;
}
