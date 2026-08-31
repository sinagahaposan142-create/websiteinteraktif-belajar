export { closeDatabaseConnection, getDatabase, type DatabaseClient } from "./client";
export { checkDatabaseConnection, type DatabaseProbe } from "./health";
export { Prisma } from "./generated/prisma/client";
export {
  AssignmentStatus,
  ClassMembershipStatus,
  ClassStatus,
  LessonSectionType,
  ResourceType,
  SubmissionStatus,
  UserRole,
  UserStatus,
} from "./generated/prisma/enums";
export type {
  Assignment,
  AuditLog,
  Category,
  Class,
  ClassMembership,
  Lesson,
  LessonProgress,
  LessonSection,
  PasswordResetToken,
  Resource,
  Session,
  Submission,
  Subject,
  Topic,
  User,
} from "./generated/prisma/client";
