import { getDatabase } from "@belajargratis/database";
import type { AssignmentStatus, SubmissionStatus } from "@belajargratis/database";

/**
 * Thin persistence layer for the assignment domain (assignments + submissions).
 * All Prisma access flows through here with narrow select so the service stays
 * free of Prisma specifics and is unit-testable.
 */

export { recordAuditLog } from "../auth/auth.repository";
export { findClassById, findMembership } from "../class/class.repository";

export interface AssignmentRecord {
  readonly classId: string;
  readonly createdAt: Date;
  readonly description: string | null;
  readonly dueAt: Date | null;
  readonly id: string;
  readonly scheduledAt: Date | null;
  readonly status: AssignmentStatus;
  readonly teacherId: string;
  readonly title: string;
  readonly updatedAt: Date;
}

export interface SubmissionRecord {
  readonly assignmentId: string;
  readonly content: string | null;
  readonly grade: string | null;
  readonly id: string;
  readonly status: SubmissionStatus;
  readonly studentId: string;
  readonly submittedAt: Date;
}

export interface CreateAssignmentInput {
  readonly classId: string;
  readonly description: string | null;
  readonly dueAt: Date | null;
  readonly scheduledAt: Date | null;
  readonly status: AssignmentStatus;
  readonly teacherId: string;
  readonly title: string;
}

export interface UpdateAssignmentInput {
  readonly description?: string | null;
  readonly dueAt?: Date | null;
  readonly scheduledAt?: Date | null;
  readonly title?: string;
}

const assignmentSelect = {
  classId: true,
  createdAt: true,
  description: true,
  dueAt: true,
  id: true,
  scheduledAt: true,
  status: true,
  teacherId: true,
  title: true,
  updatedAt: true,
} as const;

const submissionSelect = {
  assignmentId: true,
  content: true,
  grade: true,
  id: true,
  status: true,
  studentId: true,
  submittedAt: true,
} as const;

export async function createAssignment(input: CreateAssignmentInput): Promise<AssignmentRecord> {
  return getDatabase().assignment.create({
    data: {
      classId: input.classId,
      description: input.description,
      dueAt: input.dueAt,
      scheduledAt: input.scheduledAt,
      status: input.status,
      teacherId: input.teacherId,
      title: input.title,
    },
    select: assignmentSelect,
  });
}

export async function findAssignmentById(id: string): Promise<AssignmentRecord | null> {
  return getDatabase().assignment.findUnique({ select: assignmentSelect, where: { id } });
}

export async function updateAssignment(
  id: string,
  input: UpdateAssignmentInput,
): Promise<AssignmentRecord> {
  return getDatabase().assignment.update({
    data: {
      description: input.description,
      dueAt: input.dueAt,
      scheduledAt: input.scheduledAt,
      title: input.title,
    },
    select: assignmentSelect,
    where: { id },
  });
}

export async function setAssignmentSchedule(
  id: string,
  scheduledAt: Date,
  status: AssignmentStatus,
): Promise<AssignmentRecord> {
  return getDatabase().assignment.update({
    data: { scheduledAt, status },
    select: assignmentSelect,
    where: { id },
  });
}

export async function setAssignmentStatus(
  id: string,
  status: AssignmentStatus,
): Promise<AssignmentRecord> {
  return getDatabase().assignment.update({
    data: { status },
    select: assignmentSelect,
    where: { id },
  });
}

export async function listAssignmentsForClass(
  classId: string,
  statuses?: readonly AssignmentStatus[],
): Promise<AssignmentRecord[]> {
  return getDatabase().assignment.findMany({
    orderBy: { createdAt: "desc" },
    select: assignmentSelect,
    where: { classId, ...(statuses ? { status: { in: [...statuses] } } : {}) },
  });
}

export async function createSubmission(
  assignmentId: string,
  studentId: string,
  content: string | null,
): Promise<SubmissionRecord> {
  return getDatabase().submission.create({
    data: { assignmentId, content, status: "SUBMITTED", studentId },
    select: submissionSelect,
  });
}

export async function findSubmission(
  assignmentId: string,
  studentId: string,
): Promise<SubmissionRecord | null> {
  return getDatabase().submission.findUnique({
    select: submissionSelect,
    where: { assignmentId_studentId: { assignmentId, studentId } },
  });
}

export async function listSubmissionsForAssignment(
  assignmentId: string,
): Promise<SubmissionRecord[]> {
  return getDatabase().submission.findMany({
    orderBy: { submittedAt: "asc" },
    select: submissionSelect,
    where: { assignmentId },
  });
}
