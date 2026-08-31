import { describe, expect, it } from "vitest";

import { authorize, can, permissionsForRole, roleHasPermission } from "./rbac";

const admin = { id: "admin-1", role: "ADMIN", status: "ACTIVE" } as const;
const teacher = { id: "teacher-1", role: "TEACHER", status: "ACTIVE" } as const;

describe("rbac", () => {
  it("grants admins management permissions", () => {
    expect(roleHasPermission("ADMIN", "user:manage:any")).toBe(true);
    expect(can(admin, { permission: "user:manage:any" })).toBe(true);
  });

  it("denies non-admins management permissions", () => {
    expect(roleHasPermission("TEACHER", "user:manage:any")).toBe(false);
    expect(can(teacher, { permission: "user:manage:any" })).toBe(false);
  });

  it("enforces ownership for :self permissions", () => {
    expect(
      can(teacher, { permission: "account:read:self", resourceOwnerId: "teacher-1" }),
    ).toBe(true);
    expect(
      can(teacher, { permission: "account:read:self", resourceOwnerId: "someone-else" }),
    ).toBe(false);
  });

  it("allows :self permissions when no owner is specified", () => {
    expect(can(teacher, { permission: "account:read:self" })).toBe(true);
  });

  it("denies every permission to non-active accounts", () => {
    const suspended = { id: "teacher-1", role: "TEACHER", status: "SUSPENDED" } as const;
    expect(can(suspended, { permission: "account:read:self", resourceOwnerId: "teacher-1" })).toBe(
      false,
    );
  });

  it("authorize throws an exposable 403 when denied", () => {
    expect(() => authorize(teacher, { permission: "user:manage:any" })).toThrowError();
    try {
      authorize(teacher, { permission: "audit:read:any" });
    } catch (error) {
      expect(error).toMatchObject({ code: "FORBIDDEN", expose: true, statusCode: 403 });
    }
  });

  it("authorize passes silently when allowed", () => {
    expect(() => authorize(admin, { permission: "audit:read:any" })).not.toThrow();
  });

  it("exposes the permission set for a role", () => {
    expect(permissionsForRole("STUDENT")).toContain("account:read:self");
    expect(permissionsForRole("STUDENT")).not.toContain("user:manage:any");
  });
});
