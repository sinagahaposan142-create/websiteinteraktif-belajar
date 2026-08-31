export interface SessionCookieConfig {
  readonly name: string;
  readonly secure: boolean;
  readonly ttlHours: number;
}

export interface SessionCookieAttributes {
  readonly httpOnly: true;
  readonly maxAge: number;
  readonly path: "/";
  readonly sameSite: "lax";
  readonly secure: boolean;
}

/**
 * Attributes for the session cookie. `httpOnly` blocks script access,
 * `sameSite=lax` mitigates CSRF for the cookie while allowing top-level
 * navigation, and `secure` is driven by configuration (enabled in production).
 */
export function buildSessionCookieAttributes(config: SessionCookieConfig): SessionCookieAttributes {
  return {
    httpOnly: true,
    maxAge: config.ttlHours * 3_600,
    path: "/",
    sameSite: "lax",
    secure: config.secure,
  };
}

/** Attributes that immediately expire the session cookie on logout. */
export function buildClearedSessionCookieAttributes(
  config: Pick<SessionCookieConfig, "secure">,
): SessionCookieAttributes {
  return {
    httpOnly: true,
    maxAge: 0,
    path: "/",
    sameSite: "lax",
    secure: config.secure,
  };
}
