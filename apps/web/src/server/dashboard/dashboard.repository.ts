import { getDatabase } from "@belajargratis/database";

export async function getAccountSnapshot(userId: string) {
  const database = getDatabase();
  const [user, auditLogs] = await Promise.all([
    database.user.findUnique({
      where: { id: userId },
      select: { createdAt: true },
    }),
    database.auditLog.findMany({
      where: { actorId: userId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { action: true, createdAt: true, id: true },
    }),
  ]);

  return { auditLogs, user };
}

export async function getAdminSnapshot(now: Date = new Date()) {
  const database = getDatabase();
  const [
    totalUsers,
    teachers,
    students,
    parents,
    activeUsers,
    suspendedUsers,
    activeSessions,
    recentUsers,
    recentActivity,
  ] = await Promise.all([
    database.user.count(),
    database.user.count({ where: { role: "TEACHER" } }),
    database.user.count({ where: { role: "STUDENT" } }),
    database.user.count({ where: { role: "PARENT" } }),
    database.user.count({ where: { status: "ACTIVE" } }),
    database.user.count({ where: { status: "SUSPENDED" } }),
    database.session.count({
      where: { expiresAt: { gt: now }, user: { status: "ACTIVE" } },
    }),
    database.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 7,
      select: {
        createdAt: true,
        displayName: true,
        email: true,
        id: true,
        role: true,
        status: true,
      },
    }),
    database.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { action: true, createdAt: true, id: true },
    }),
  ]);

  return {
    activeSessions,
    activeUsers,
    parents,
    recentActivity,
    recentUsers,
    students,
    suspendedUsers,
    teachers,
    totalUsers,
  };
}
