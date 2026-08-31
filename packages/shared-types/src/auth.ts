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
  "ai:generate:own",
  "ai:recommend:self",
  "analytics:read:admin",
  "analytics:read:child",
  "analytics:read:class",
  "analytics:read:self",
  "announcement:manage:own",
  "announcement:read:member",
  "assignment:manage:own",
  "attendance:manage:own",
  "attendance:read:self",
  "calendar:read:member",
  "discussion:participate:member",
  "feature-flag:manage:any",
  "flashcard:manage:own",
  "library:manage:own",
  "library:read:member",
  "notification:read:self",
  "report:read:own",
  "assignment:read:member",
  "attempt:create:self",
  "attempt:read:self",
  "audit:read:any",
  "class:manage:own",
  "class:read:member",
  "enrollment:join",
  "enrollment:manage:own",
  "gamification:leaderboard:manage:own",
  "gamification:read:self",
  "gamification:rules:manage:any",
  "lesson:manage:own",
  "lesson:progress:self",
  "lesson:read:member",
  "live-quiz:host:own",
  "live-quiz:join",
  "question-bank:manage:own",
  "quiz:manage:own",
  "quiz:read:member",
  "role:assign:any",
  "submission:create:self",
  "submission:read:self",
  "subject:manage:any",
  "subject:read:any",
  "user:manage:any",
  "user:read:any",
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
