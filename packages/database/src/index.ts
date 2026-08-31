export { closeDatabaseConnection, getDatabase, type DatabaseClient } from "./client";
export { checkDatabaseConnection, type DatabaseProbe } from "./health";
export { Prisma } from "./generated/prisma/client";
export {
  AssignmentStatus,
  ClassMembershipStatus,
  ClassStatus,
  LessonSectionType,
  QuestionDifficulty,
  QuestionType,
  QuizAttemptStatus,
  QuizStatus,
  ResourceType,
  SubmissionStatus,
  UserRole,
  UserStatus,
} from "./generated/prisma/enums";
export type {
  Assignment,
  AuditLog,
  BankQuestion,
  Category,
  Class,
  ClassMembership,
  Lesson,
  LessonProgress,
  LessonSection,
  PasswordResetToken,
  Quiz,
  QuizAnswer,
  QuizAttempt,
  QuizQuestion,
  Resource,
  Session,
  Submission,
  Subject,
  Topic,
  User,
} from "./generated/prisma/client";
