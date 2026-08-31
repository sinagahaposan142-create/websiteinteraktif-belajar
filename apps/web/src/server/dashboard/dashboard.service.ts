import type { AuthSession } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";

import type {
  DashboardActivity,
  DashboardData,
} from "@/features/dashboard/dashboard.types";

import { getAccountSnapshot, getAdminSnapshot } from "./dashboard.repository";

function mapActivity(
  records: readonly { readonly action: string; readonly createdAt: Date; readonly id: string }[],
): readonly DashboardActivity[] {
  return records.map((record) => ({
    action: record.action,
    id: record.id,
    occurredAt: record.createdAt.toISOString(),
  }));
}

export async function getDashboardData(session: AuthSession): Promise<DashboardData> {
  const account = await getAccountSnapshot(session.user.id);
  if (!account.user) {
    throw new AppError("The signed-in account could not be found.", {
      code: "NOT_FOUND",
      statusCode: 404,
    });
  }

  const base = {
    createdAt: account.user.createdAt.toISOString(),
    recentActivity: mapActivity(account.auditLogs),
    sessionExpiresAt: session.session.expiresAt,
    user: session.user,
  };

  switch (session.user.role) {
    case "ADMIN": {
      const admin = await getAdminSnapshot();
      return {
        ...base,
        ...admin,
        kind: "admin",
        recentActivity: mapActivity(admin.recentActivity),
        recentUsers: admin.recentUsers.map((user) => ({
          ...user,
          createdAt: user.createdAt.toISOString(),
        })),
      };
    }
    case "TEACHER":
      return { ...base, kind: "teacher" };
    case "STUDENT":
      return { ...base, kind: "student" };
    case "PARENT":
      return { ...base, kind: "parent" };
  }
}
