import { AssignmentStatus } from "@belajargratis/database";
import type { AuthenticatedUser } from "@belajargratis/shared-types";
import { AppError } from "@belajargratis/utils";
import type {
  CreateAssignmentInput,
  ScheduleAssignmentInput,
  SubmitAssignmentInput,
  UpdateAssignmentInput,
} from "@belajargratis/validation";

import type { RequestContext } from "../auth/request-context";
import { syncSourcedEvent } from "../calendar";
import { listActiveMembers } from "../class/class.repository";
import { notifyMany } from "../notification";
import * as repository from "./assignment.repository";

export interface AssignmentDto {
  readonly classId: string;
  readonly createdAt: string;
  readonly description: string | null;
  readonly dueAt: string | null;
  readonly id: string;
  readonly scheduledAt: string | null;
  readonly status: string;
  readonly teacherId: string;
  readonly title: string;
  readonly updatedAt: string;
}

export interface SubmissionDto {
  readonly assignmentId: string;
  readonly content: string | null;
  readonly grade: string | null;
  readonly id: string;
  readonly status: string;
  readonly studentId: string;
  readonly submittedAt: string;
}

export interface SubmissionStatusDto {
  readonly studentSubmission: SubmissionDto | null;
  readonly submissions: readonly SubmissionDto[];
}

// Assignments that a class member is allowed to see. DRAFT assignments are the
// teacher's private working copy and are never visible to students.
const STUDENT_VISIBLE_STATUSES = [AssignmentStatus.SCHEDULED, AssignmentStatus.PUBLISHED] as const;

function badRequest(message: string): AppError {
  return new AppError(message, { code: "BAD_REQUEST", expose: true, statusCode: 400 });
}

function conflict(message: string): AppError {
  return new AppError(message, { code: "CONFLICT", expose: true, statusCode: 409 });
}

function forbidden(message: string): AppError {
  return new AppError(message, { code: "FORBIDDEN", expose: true, statusCode: 403 });
}

function notFound(message: string): AppError {
  return new AppError(message, { code: "NOT_FOUND", expose: true, statusCode: 404 });
}

function toAssignmentDto(record: repository.AssignmentRecord): AssignmentDto {
  return {
    classId: record.classId,
    createdAt: record.createdAt.toISOString(),
    description: record.description,
    dueAt: record.dueAt ? record.dueAt.toISOString() : null,
    id: record.id,
    scheduledAt: record.scheduledAt ? record.scheduledAt.toISOString() : null,
    status: record.status,
    teacherId: record.teacherId,
    title: record.title,
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toSubmissionDto(record: repository.SubmissionRecord): SubmissionDto {
  return {
    assignmentId: record.assignmentId,
    content: record.content,
    grade: record.grade,
    id: record.id,
    status: record.status,
    studentId: record.studentId,
    submittedAt: record.submittedAt.toISOString(),
  };
}

/** Loads the class and confirms the actor is its owning teacher. */
async function assertOwnsClass(classId: string, actor: AuthenticatedUser): Promise<void> {
  const record = await repository.findClassById(classId);
  if (!record) {
    throw notFound("Class not found.");
  }
  if (record.teacherId !== actor.id) {
    throw forbidden("You do not manage this class.");
  }
}

/**
 * Loads an assignment and confirms the actor owns the assignment's class.
 * Returns the assignment record so callers avoid a second fetch.
 */
async function loadOwnedAssignment(
  assignmentId: string,
  actor: AuthenticatedUser,
): Promise<repository.AssignmentRecord> {
  const assignment = await repository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw notFound("Assignment not found.");
  }
  if (assignment.teacherId !== actor.id) {
    const classRecord = await repository.findClassById(assignment.classId);
    if (!classRecord || classRecord.teacherId !== actor.id) {
      throw forbidden("You do not manage this assignment.");
    }
  }
  return assignment;
}

async function assertActiveMember(classId: string, actor: AuthenticatedUser): Promise<void> {
  const membership = await repository.findMembership(classId, actor.id);
  if (!membership || membership.status !== "ACTIVE") {
    throw forbidden("You are not a member of this class.");
  }
}

/**
 * Cross-feature integration for an assignment: mirror it onto the calendar and,
 * when it has a deadline, notify active class members. Both are idempotent
 * (calendar by source id, notifications by dedupe key) and best-effort — an
 * integration failure must never fail the assignment mutation itself.
 */
async function syncAssignmentIntegrations(record: repository.AssignmentRecord): Promise<void> {
  try {
    if (record.dueAt) {
      await syncSourcedEvent({
        classId: record.classId,
        endAt: record.dueAt,
        sourceId: record.id,
        sourceType: "assignment",
        startAt: record.dueAt,
        title: `Assignment due: ${record.title}`,
        type: "ASSIGNMENT",
      });
    }
    // Only published/scheduled assignments are visible to students, so only
    // then do we notify. DRAFT stays private to the teacher.
    if (record.dueAt && record.status !== "DRAFT") {
      const members = await listActiveMembers(record.classId);
      await notifyMany(
        members.map((member) => member.studentId),
        {
          body: `Deadline: ${record.dueAt.toISOString()}`,
          dedupeKey: `assignment-due:${record.id}`,
          linkUrl: `/dashboard/assignments/${record.id}`,
          title: `Assignment due soon: ${record.title}`,
          type: "ASSIGNMENT_DUE",
        },
      );
    }
  } catch {
    // Integrations are non-critical side effects.
  }
}

/**
 * Teacher creates an assignment inside a class they own. "Assign to class" is
 * inherent to creation: the assignment is bound to `classId` from the start, so
 * assigning == creating (and later publishing) within the owned class.
 */
export async function createAssignment(
  input: CreateAssignmentInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<AssignmentDto> {
  await assertOwnsClass(input.classId, actor);

  const record = await repository.createAssignment({
    classId: input.classId,
    description: input.description ?? null,
    dueAt: input.dueAt ?? null,
    scheduledAt: input.scheduledAt ?? null,
    status: input.status,
    teacherId: actor.id,
    title: input.title,
  });

  await repository.recordAuditLog({
    action: "assignment.create",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: record.id,
    targetType: "assignment",
    userAgent: context.userAgent,
  });

  await syncAssignmentIntegrations(record);

  return toAssignmentDto(record);
}

/** Teacher edits an assignment (title/description and the deadline via dueAt). */
export async function updateAssignment(
  assignmentId: string,
  input: UpdateAssignmentInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<AssignmentDto> {
  await loadOwnedAssignment(assignmentId, actor);

  const record = await repository.updateAssignment(assignmentId, {
    description: input.description,
    dueAt: input.dueAt,
    scheduledAt: input.scheduledAt,
    title: input.title,
  });

  await repository.recordAuditLog({
    action: "assignment.update",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: assignmentId,
    targetType: "assignment",
    userAgent: context.userAgent,
  });

  return toAssignmentDto(record);
}

/** Teacher schedules an assignment: sets scheduledAt and moves it to SCHEDULED. */
export async function scheduleAssignment(
  assignmentId: string,
  input: ScheduleAssignmentInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<AssignmentDto> {
  const assignment = await loadOwnedAssignment(assignmentId, actor);

  if (assignment.dueAt && input.scheduledAt >= assignment.dueAt) {
    throw badRequest("The scheduled time must be before the deadline.");
  }

  const record = await repository.setAssignmentSchedule(
    assignmentId,
    input.scheduledAt,
    AssignmentStatus.SCHEDULED,
  );

  await repository.recordAuditLog({
    action: "assignment.schedule",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: assignmentId,
    targetType: "assignment",
    userAgent: context.userAgent,
  });

  return toAssignmentDto(record);
}

/** Teacher publishes an assignment, making it visible and open for submission. */
export async function publishAssignment(
  assignmentId: string,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<AssignmentDto> {
  await loadOwnedAssignment(assignmentId, actor);

  const record = await repository.setAssignmentStatus(assignmentId, AssignmentStatus.PUBLISHED);

  await repository.recordAuditLog({
    action: "assignment.publish",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: assignmentId,
    targetType: "assignment",
    userAgent: context.userAgent,
  });

  await syncAssignmentIntegrations(record);

  return toAssignmentDto(record);
}

/**
 * Lists assignments for a class. The owning teacher sees everything (including
 * DRAFT); an active member student sees only SCHEDULED/PUBLISHED assignments.
 */
export async function listClassAssignments(
  classId: string,
  actor: AuthenticatedUser,
): Promise<AssignmentDto[]> {
  const classRecord = await repository.findClassById(classId);
  if (!classRecord) {
    throw notFound("Class not found.");
  }

  if (classRecord.teacherId === actor.id) {
    const records = await repository.listAssignmentsForClass(classId);
    return records.map(toAssignmentDto);
  }

  await assertActiveMember(classId, actor);
  const records = await repository.listAssignmentsForClass(classId, STUDENT_VISIBLE_STATUSES);
  return records.map(toAssignmentDto);
}

/** Loads a single assignment for the owning teacher or an active member. */
export async function getAssignment(
  assignmentId: string,
  actor: AuthenticatedUser,
): Promise<AssignmentDto> {
  const assignment = await repository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw notFound("Assignment not found.");
  }

  if (assignment.teacherId === actor.id) {
    return toAssignmentDto(assignment);
  }

  const classRecord = await repository.findClassById(assignment.classId);
  if (classRecord && classRecord.teacherId === actor.id) {
    return toAssignmentDto(assignment);
  }

  await assertActiveMember(assignment.classId, actor);
  // Students never see DRAFT assignments even via a direct id lookup.
  if (assignment.status === AssignmentStatus.DRAFT) {
    throw forbidden("This assignment is not available.");
  }

  return toAssignmentDto(assignment);
}

/**
 * Active member student submits work for an assignment. The assignment must be
 * open (PUBLISHED, or SCHEDULED once its scheduledAt has passed), the deadline
 * must not have passed, and only one submission per student is allowed.
 */
export async function submitAssignment(
  assignmentId: string,
  input: SubmitAssignmentInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<SubmissionDto> {
  const assignment = await repository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw notFound("Assignment not found.");
  }

  await assertActiveMember(assignment.classId, actor);

  // Submitting is a mutation, so an archived class freezes it. Students keep
  // read access to an archived class (listing/viewing assignments) but can no
  // longer submit work against it.
  const classRecord = await repository.findClassById(assignment.classId);
  if (classRecord && classRecord.status === "ARCHIVED") {
    throw forbidden("This class is archived and no longer accepts submissions.");
  }

  const now = new Date();
  const isOpen =
    assignment.status === AssignmentStatus.PUBLISHED ||
    (assignment.status === AssignmentStatus.SCHEDULED &&
      assignment.scheduledAt !== null &&
      assignment.scheduledAt <= now);
  if (!isOpen) {
    throw forbidden("This assignment is not open for submissions yet.");
  }

  if (assignment.dueAt && now > assignment.dueAt) {
    throw badRequest("The deadline for this assignment has passed.");
  }

  const existing = await repository.findSubmission(assignmentId, actor.id);
  if (existing) {
    throw conflict("You have already submitted this assignment.");
  }

  const record = await repository.createSubmission(assignmentId, actor.id, input.content);

  await repository.recordAuditLog({
    action: "assignment.submit",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: assignmentId,
    targetType: "submission",
    userAgent: context.userAgent,
  });

  return toSubmissionDto(record);
}

/**
 * Returns submission status for an assignment. The owning teacher receives every
 * submission; an active member student receives only their own submission.
 */
export async function getSubmissionStatus(
  assignmentId: string,
  actor: AuthenticatedUser,
): Promise<SubmissionStatusDto> {
  const assignment = await repository.findAssignmentById(assignmentId);
  if (!assignment) {
    throw notFound("Assignment not found.");
  }

  let isOwner = assignment.teacherId === actor.id;
  if (!isOwner) {
    const classRecord = await repository.findClassById(assignment.classId);
    isOwner = classRecord?.teacherId === actor.id;
  }

  if (isOwner) {
    const records = await repository.listSubmissionsForAssignment(assignmentId);
    return { studentSubmission: null, submissions: records.map(toSubmissionDto) };
  }

  await assertActiveMember(assignment.classId, actor);
  const own = await repository.findSubmission(assignmentId, actor.id);
  return { studentSubmission: own ? toSubmissionDto(own) : null, submissions: [] };
}
