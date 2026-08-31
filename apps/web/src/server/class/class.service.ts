import { getServerEnv } from "@belajargratis/config";
import type { AuthenticatedUser } from "@belajargratis/shared-types";
import type { Class, ClassMembership } from "@belajargratis/database";
import { AppError } from "@belajargratis/utils";
import type {
  AddStudentInput,
  CreateClassInput,
  JoinClassInput,
  RemoveStudentInput,
  UpdateClassInput,
} from "@belajargratis/validation";
import { toString as qrToString } from "qrcode";

import type { RequestContext } from "../auth/request-context";
import * as repository from "./class.repository";

export interface ClassDto {
  readonly allowSelfLeave: boolean;
  readonly createdAt: string;
  readonly description: string | null;
  readonly id: string;
  readonly joinCode: string;
  readonly name: string;
  readonly status: string;
  readonly teacherId: string;
  readonly updatedAt: string;
}

export interface ClassMemberDto {
  readonly displayName: string;
  readonly email: string;
  readonly joinedAt: string;
  readonly membershipId: string;
  readonly status: string;
  readonly studentId: string;
}

export interface JoinQrDto {
  readonly joinCode: string;
  readonly joinUrl: string;
  readonly qr: string;
}

/**
 * Unambiguous uppercase alphanumeric alphabet (excludes O/0/I/1) for join codes
 * that are easy to read aloud and type. Codes are short and human-facing, not a
 * security boundary; membership authorization still enforces access.
 */
const JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const JOIN_CODE_LENGTH = 8;
const JOIN_CODE_MAX_ATTEMPTS = 10;

function generateJoinCode(): string {
  const bytes = new Uint8Array(JOIN_CODE_LENGTH);
  globalThis.crypto.getRandomValues(bytes);
  let code = "";
  for (const byte of bytes) {
    code += JOIN_CODE_ALPHABET[byte % JOIN_CODE_ALPHABET.length];
  }
  return code;
}

async function generateUniqueJoinCode(): Promise<string> {
  for (let attempt = 0; attempt < JOIN_CODE_MAX_ATTEMPTS; attempt += 1) {
    const code = generateJoinCode();
    const existing = await repository.findClassByJoinCode(code);
    if (!existing) {
      return code;
    }
  }
  throw new AppError("Unable to allocate a unique join code. Please try again.", {
    code: "INTERNAL_ERROR",
    expose: false,
    statusCode: 500,
  });
}

function toClassDto(record: Class): ClassDto {
  return {
    allowSelfLeave: record.allowSelfLeave,
    createdAt: record.createdAt.toISOString(),
    description: record.description,
    id: record.id,
    joinCode: record.joinCode,
    name: record.name,
    status: record.status,
    teacherId: record.teacherId,
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toMemberDto(member: repository.MemberSummary): ClassMemberDto {
  return {
    displayName: member.displayName,
    email: member.email,
    joinedAt: member.joinedAt.toISOString(),
    membershipId: member.membershipId,
    status: member.status,
    studentId: member.studentId,
  };
}

function forbidden(message: string): AppError {
  return new AppError(message, { code: "FORBIDDEN", expose: true, statusCode: 403 });
}

function notFound(message: string): AppError {
  return new AppError(message, { code: "NOT_FOUND", expose: true, statusCode: 404 });
}

function conflict(message: string): AppError {
  return new AppError(message, { code: "CONFLICT", expose: true, statusCode: 409 });
}

async function loadOwnedClass(classId: string, actor: AuthenticatedUser): Promise<Class> {
  const record = await repository.findClassById(classId);
  if (!record) {
    throw notFound("Class not found.");
  }
  if (record.teacherId !== actor.id) {
    throw forbidden("You do not manage this class.");
  }
  return record;
}

function buildJoinUrl(joinCode: string): string {
  const base = getServerEnv().APP_URL.replace(/\/+$/, "");
  return `${base}/classes/join?code=${encodeURIComponent(joinCode)}`;
}

export async function createClass(
  input: CreateClassInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<ClassDto> {
  const joinCode = await generateUniqueJoinCode();
  const record = await repository.createClass({
    allowSelfLeave: input.allowSelfLeave ?? true,
    description: input.description ?? null,
    joinCode,
    name: input.name,
    teacherId: actor.id,
  });

  await repository.recordAuditLog({
    action: "class.create",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: record.id,
    targetType: "class",
    userAgent: context.userAgent,
  });

  return toClassDto(record);
}

export async function listOwnClasses(actor: AuthenticatedUser): Promise<ClassDto[]> {
  const records = await repository.listClassesForTeacher(actor.id);
  return records.map(toClassDto);
}

export async function updateClass(
  classId: string,
  input: UpdateClassInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<ClassDto> {
  await loadOwnedClass(classId, actor);
  const record = await repository.updateClass(classId, {
    allowSelfLeave: input.allowSelfLeave,
    description: input.description,
    name: input.name,
  });

  await repository.recordAuditLog({
    action: "class.update",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: classId,
    targetType: "class",
    userAgent: context.userAgent,
  });

  return toClassDto(record);
}

export async function archiveClass(
  classId: string,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<ClassDto> {
  await loadOwnedClass(classId, actor);
  const record = await repository.setClassStatus(classId, "ARCHIVED");

  await repository.recordAuditLog({
    action: "class.archive",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: classId,
    targetType: "class",
    userAgent: context.userAgent,
  });

  return toClassDto(record);
}

export async function regenerateJoinCode(
  classId: string,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<ClassDto> {
  await loadOwnedClass(classId, actor);
  const joinCode = await generateUniqueJoinCode();
  const record = await repository.updateJoinCode(classId, joinCode);

  await repository.recordAuditLog({
    action: "class.join_code.regenerate",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: classId,
    targetType: "class",
    userAgent: context.userAgent,
  });

  return toClassDto(record);
}

export async function generateJoinQr(
  classId: string,
  actor: AuthenticatedUser,
): Promise<JoinQrDto> {
  const record = await loadOwnedClass(classId, actor);
  const joinUrl = buildJoinUrl(record.joinCode);
  const qr = await qrToString(joinUrl, { errorCorrectionLevel: "M", type: "svg" });

  return { joinCode: record.joinCode, joinUrl, qr };
}

export async function listMembers(
  classId: string,
  actor: AuthenticatedUser,
): Promise<ClassMemberDto[]> {
  const record = await repository.findClassById(classId);
  if (!record) {
    throw notFound("Class not found.");
  }

  if (record.teacherId !== actor.id) {
    const membership = await repository.findMembership(classId, actor.id);
    if (!membership || membership.status !== "ACTIVE") {
      throw forbidden("You are not a member of this class.");
    }
  }

  const members = await repository.listActiveMembers(classId);
  return members.map(toMemberDto);
}

export async function addStudent(
  classId: string,
  input: AddStudentInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<ClassMemberDto> {
  await loadOwnedClass(classId, actor);

  const student = await repository.findUserByEmail(input.email);
  if (!student) {
    throw notFound("No account exists for that email address.");
  }
  if (student.role !== "STUDENT") {
    throw new AppError("Only student accounts can be enrolled in a class.", {
      code: "BAD_REQUEST",
      expose: true,
      statusCode: 400,
    });
  }

  const existing = await repository.findMembership(classId, student.id);
  if (existing?.status === "ACTIVE") {
    throw conflict("This student is already enrolled in the class.");
  }

  const membership: ClassMembership = existing
    ? await repository.setMembershipStatus(existing.id, "ACTIVE")
    : await repository.createMembership(classId, student.id);

  await repository.recordAuditLog({
    action: "class.member.add",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: student.id,
    targetType: "class_membership",
    userAgent: context.userAgent,
  });

  return {
    displayName: student.displayName,
    email: student.email,
    joinedAt: membership.joinedAt.toISOString(),
    membershipId: membership.id,
    status: membership.status,
    studentId: student.id,
  };
}

export async function removeStudent(
  classId: string,
  input: RemoveStudentInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<void> {
  await loadOwnedClass(classId, actor);

  const membership = await repository.findMembership(classId, input.studentId);
  if (!membership || membership.status !== "ACTIVE") {
    throw notFound("This student is not an active member of the class.");
  }

  await repository.setMembershipStatus(membership.id, "REMOVED");

  await repository.recordAuditLog({
    action: "class.member.remove",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: input.studentId,
    targetType: "class_membership",
    userAgent: context.userAgent,
  });
}

export async function joinClass(
  input: JoinClassInput,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<ClassMemberDto> {
  const record = await repository.findClassByJoinCode(input.joinCode);
  if (!record || record.status !== "ACTIVE") {
    throw notFound("No active class was found for that join code.");
  }

  const existing = await repository.findMembership(record.id, actor.id);
  if (existing?.status === "ACTIVE") {
    throw conflict("You have already joined this class.");
  }

  const membership: ClassMembership = existing
    ? await repository.setMembershipStatus(existing.id, "ACTIVE")
    : await repository.createMembership(record.id, actor.id);

  await repository.recordAuditLog({
    action: "class.member.join",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: record.id,
    targetType: "class_membership",
    userAgent: context.userAgent,
  });

  return {
    displayName: actor.displayName,
    email: actor.email,
    joinedAt: membership.joinedAt.toISOString(),
    membershipId: membership.id,
    status: membership.status,
    studentId: actor.id,
  };
}

export async function leaveClass(
  classId: string,
  actor: AuthenticatedUser,
  context: RequestContext,
): Promise<void> {
  const record = await repository.findClassById(classId);
  if (!record) {
    throw notFound("Class not found.");
  }

  const membership = await repository.findMembership(classId, actor.id);
  if (!membership || membership.status !== "ACTIVE") {
    throw notFound("You are not an active member of this class.");
  }

  if (!record.allowSelfLeave) {
    throw forbidden("This class does not allow students to leave on their own.");
  }

  await repository.setMembershipStatus(membership.id, "LEFT");

  await repository.recordAuditLog({
    action: "class.member.leave",
    actorId: actor.id,
    ipAddress: context.ipAddress,
    targetId: classId,
    targetType: "class_membership",
    userAgent: context.userAgent,
  });
}
