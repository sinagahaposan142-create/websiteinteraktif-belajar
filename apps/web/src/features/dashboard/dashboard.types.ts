import type { AuthenticatedUser, Role } from "@belajargratis/shared-types";

export interface DashboardActivity {
  readonly action: string;
  readonly id: string;
  readonly occurredAt: string;
}

export interface DashboardAccount {
  readonly createdAt: string;
  readonly sessionExpiresAt: string;
  readonly user: AuthenticatedUser;
}

export interface AdminRecentUser {
  readonly createdAt: string;
  readonly displayName: string;
  readonly email: string;
  readonly id: string;
  readonly role: Role;
  readonly status: "ACTIVE" | "SUSPENDED";
}

export interface AdminDashboardData extends DashboardAccount {
  readonly kind: "admin";
  readonly activeSessions: number;
  readonly activeUsers: number;
  readonly parents: number;
  readonly recentActivity: readonly DashboardActivity[];
  readonly recentUsers: readonly AdminRecentUser[];
  readonly students: number;
  readonly suspendedUsers: number;
  readonly teachers: number;
  readonly totalUsers: number;
}

export interface TeacherDashboardData extends DashboardAccount {
  readonly kind: "teacher";
  readonly recentActivity: readonly DashboardActivity[];
}

export interface StudentDashboardData extends DashboardAccount {
  readonly kind: "student";
  readonly recentActivity: readonly DashboardActivity[];
}

export interface ParentDashboardData extends DashboardAccount {
  readonly kind: "parent";
  readonly recentActivity: readonly DashboardActivity[];
}

export type DashboardData =
  | AdminDashboardData
  | TeacherDashboardData
  | StudentDashboardData
  | ParentDashboardData;
