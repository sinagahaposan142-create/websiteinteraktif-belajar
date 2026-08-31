import type { Permission, Role, UserStatus } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";

/**
 * Single source of truth for the role-to-capability mapping. Authorization is
 * expressed as permissions (+ optional resource ownership) so call sites never
 * hard-code role names and the mapping can evolve in one place.
 */
export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  ADMIN: [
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
    "assignment:read:member",
    "attempt:read:self",
    "attendance:manage:own",
    "attendance:read:self",
    "audit:read:any",
    "calendar:read:member",
    "discussion:participate:member",
    "feature-flag:manage:any",
    "flashcard:manage:own",
    "library:manage:own",
    "library:read:member",
    "notification:read:self",
    "report:read:own",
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
  ],
  TEACHER: [
    "account:read:self",
    "account:update:self",
    "ai:generate:own",
    "ai:recommend:self",
    "analytics:read:class",
    "analytics:read:self",
    "announcement:manage:own",
    "announcement:read:member",
    "assignment:manage:own",
    "assignment:read:member",
    "attempt:read:self",
    "attendance:manage:own",
    "calendar:read:member",
    "discussion:participate:member",
    "flashcard:manage:own",
    "library:manage:own",
    "library:read:member",
    "notification:read:self",
    "report:read:own",
    "class:manage:own",
    "class:read:member",
    "enrollment:manage:own",
    "gamification:leaderboard:manage:own",
    "gamification:read:self",
    "lesson:manage:own",
    "lesson:read:member",
    "live-quiz:host:own",
    "question-bank:manage:own",
    "quiz:manage:own",
    "quiz:read:member",
    "subject:manage:any",
    "subject:read:any",
  ],
  STUDENT: [
    "account:read:self",
    "account:update:self",
    "ai:recommend:self",
    "analytics:read:self",
    "announcement:read:member",
    "assignment:read:member",
    "attempt:create:self",
    "attempt:read:self",
    "attendance:read:self",
    "calendar:read:member",
    "discussion:participate:member",
    "flashcard:manage:own",
    "library:read:member",
    "notification:read:self",
    "class:read:member",
    "enrollment:join",
    "gamification:read:self",
    "lesson:progress:self",
    "lesson:read:member",
    "live-quiz:join",
    "quiz:read:member",
    "submission:create:self",
    "submission:read:self",
    "subject:read:any",
  ],
  PARENT: [
    "account:read:self",
    "account:update:self",
    "analytics:read:child",
    "analytics:read:self",
    "attendance:read:self",
    "calendar:read:member",
    "notification:read:self",
  ],
};

export interface AuthorizationSubject {
  readonly id: string;
  readonly role: Role;
  readonly status: UserStatus;
}

export interface AuthorizationRequest {
  readonly permission: Permission;
  /**
   * Owner of the resource being accessed. Required to satisfy `:self`
   * permissions; ignored for `:any` permissions.
   */
  readonly resourceOwnerId?: string;
}

export function permissionsForRole(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role];
}

export function roleHasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/**
 * Pure predicate combining account status, role capability, and — for
 * ownership-scoped (`:self`) permissions — resource ownership.
 */
export function can(subject: AuthorizationSubject, request: AuthorizationRequest): boolean {
  if (subject.status !== "ACTIVE") {
    return false;
  }
  if (!roleHasPermission(subject.role, request.permission)) {
    return false;
  }
  if (request.permission.endsWith(":self")) {
    return request.resourceOwnerId === undefined || request.resourceOwnerId === subject.id;
  }
  return true;
}

/** Throws a safe, exposable 403 {@link AppError} when {@link can} is false. */
export function authorize(subject: AuthorizationSubject, request: AuthorizationRequest): void {
  if (!can(subject, request)) {
    throw new AppError("You do not have permission to perform this action.", {
      code: "FORBIDDEN",
      expose: true,
      statusCode: 403,
    });
  }
}
