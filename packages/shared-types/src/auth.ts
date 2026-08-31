export const ROLES = ["ADMIN", "TEACHER", "STUDENT", "PARENT"] as const;

export type Role = (typeof ROLES)[number];

/**
 * Roles that a self-service registration flow is allowed to create.
 * ADMIN accounts are provisioned out of band (seed/administration), never
 * through the public registration endpoint.
 */
export const SELF_REGISTERABLE_ROLES = ["TEACHER", "STUDENT", "PARENT"] as const;

export type SelfRegisterableRole = (typeof SELF_REGISTERABLE_ROLES)[number];

export const USER_STATUSES = ["ACTIVE", "SUSPENDED"] as const;

export type UserStatus = (typeof USER_STATUSES)[number];

/**
 * Fine-grained permissions. Authorization is expressed in terms of these
 * permissions (plus resource ownership) rather than raw role checks so that
 * the role-to-capability mapping can evolve without touching call sites.
 */
export const PERMISSIONS = [
  "account:read:self",
  "account:update:self",
  "user:read:any",
  "user:manage:any",
  "audit:read:any",
  "role:assign:any",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export interface AuthenticatedUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: Role;
  readonly status: UserStatus;
}

export interface AuthSessionSummary {
  readonly expiresAt: string;
}

export interface AuthSession {
  readonly user: AuthenticatedUser;
  readonly session: AuthSessionSummary;
}
