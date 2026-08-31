import { getDatabase } from "@belajargratis/database";
import type { AuthenticatedUser } from "@belajargratis/shared-types";

/**
 * Resolves the class ids an actor may see calendar events for: classes a
 * teacher owns, or classes a student is an active member of. Admins get all
 * classes. Platform-wide (classId null) events are added by the calendar query
 * itself, so this only needs the class-scoped set.
 */
export async function listAccessibleClassIds(actor: AuthenticatedUser): Promise<string[]> {
  const database = getDatabase();
  if (actor.role === "ADMIN") {
    const rows = await database.class.findMany({ select: { id: true } });
    return rows.map((row) => row.id);
  }
  if (actor.role === "TEACHER") {
    const rows = await database.class.findMany({
      select: { id: true },
      where: { teacherId: actor.id },
    });
    return rows.map((row) => row.id);
  }
  const rows = await database.classMembership.findMany({
    select: { classId: true },
    where: { status: "ACTIVE", studentId: actor.id },
  });
  return rows.map((row) => row.classId);
}
