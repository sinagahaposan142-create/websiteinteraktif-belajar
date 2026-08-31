import { getDatabase } from "@belajargratis/database";
import type {
  Class,
  ClassMembership,
  ClassMembershipStatus,
  ClassStatus,
} from "@belajargratis/database";

/**
 * Thin persistence layer for the class + membership domain. All Prisma access
 * for classes flows through here so the service stays free of Prisma specifics
 * and can be unit-tested against a small interface.
 */

export { recordAuditLog } from "../auth/auth.repository";

export interface CreateClassInput {
  readonly allowSelfLeave: boolean;
  readonly description: string | null;
  readonly joinCode: string;
  readonly name: string;
  readonly teacherId: string;
}

export interface UpdateClassInput {
  readonly allowSelfLeave?: boolean;
  readonly description?: string | null;
  readonly name?: string;
}

export interface MemberSummary {
  readonly displayName: string;
  readonly email: string;
  readonly joinedAt: Date;
  readonly membershipId: string;
  readonly status: ClassMembershipStatus;
  readonly studentId: string;
}

export interface StudentLookup {
  readonly displayName: string;
  readonly email: string;
  readonly id: string;
  readonly role: string;
  readonly status: string;
}

export async function createClass(input: CreateClassInput): Promise<Class> {
  return getDatabase().class.create({
    data: {
      allowSelfLeave: input.allowSelfLeave,
      description: input.description,
      joinCode: input.joinCode,
      name: input.name,
      teacherId: input.teacherId,
    },
  });
}

export async function findClassById(id: string): Promise<Class | null> {
  return getDatabase().class.findUnique({ where: { id } });
}

export async function findClassByJoinCode(joinCode: string): Promise<Class | null> {
  return getDatabase().class.findUnique({ where: { joinCode } });
}

export async function updateClass(id: string, input: UpdateClassInput): Promise<Class> {
  return getDatabase().class.update({
    data: {
      allowSelfLeave: input.allowSelfLeave,
      description: input.description,
      name: input.name,
    },
    where: { id },
  });
}

export async function setClassStatus(id: string, status: ClassStatus): Promise<Class> {
  return getDatabase().class.update({
    data: { status },
    where: { id },
  });
}

export async function updateJoinCode(id: string, joinCode: string): Promise<Class> {
  return getDatabase().class.update({
    data: { joinCode },
    where: { id },
  });
}

export async function listClassesForTeacher(teacherId: string): Promise<Class[]> {
  return getDatabase().class.findMany({
    orderBy: { createdAt: "desc" },
    where: { teacherId },
  });
}

export async function findUserByEmail(email: string): Promise<StudentLookup | null> {
  return getDatabase().user.findUnique({
    select: { displayName: true, email: true, id: true, role: true, status: true },
    where: { email },
  });
}

export async function findMembership(
  classId: string,
  studentId: string,
): Promise<ClassMembership | null> {
  return getDatabase().classMembership.findUnique({
    where: { classId_studentId: { classId, studentId } },
  });
}

export async function createMembership(
  classId: string,
  studentId: string,
): Promise<ClassMembership> {
  return getDatabase().classMembership.create({
    data: { classId, status: "ACTIVE", studentId },
  });
}

export async function setMembershipStatus(
  id: string,
  status: ClassMembershipStatus,
): Promise<ClassMembership> {
  return getDatabase().classMembership.update({
    data: { joinedAt: status === "ACTIVE" ? new Date() : undefined, status },
    where: { id },
  });
}

export async function listActiveMembers(classId: string): Promise<MemberSummary[]> {
  const rows = await getDatabase().classMembership.findMany({
    orderBy: { joinedAt: "asc" },
    select: {
      id: true,
      joinedAt: true,
      status: true,
      student: { select: { displayName: true, email: true, id: true } },
    },
    where: { classId, status: "ACTIVE" },
  });

  return rows.map((row) => ({
    displayName: row.student.displayName,
    email: row.student.email,
    joinedAt: row.joinedAt,
    membershipId: row.id,
    status: row.status,
    studentId: row.student.id,
  }));
}
