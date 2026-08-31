import { createApiHandler } from "@belajargratis/api";
import { createQuizSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { createQuiz, listQuizzes, type QuizDto } from "@/server/quiz";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<QuizDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "quiz:manage:own" });
    const input = validate(createQuizSchema, await readJsonBody(request));
    return createQuiz(input, session.user, getRequestContext(request));
  },
  operation: "quiz.create",
  successStatus: 201,
});

export const GET = createApiHandler<QuizDto[]>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "quiz:read:member" });
    const classId = new URL(request.url).searchParams.get("classId") ?? undefined;
    return listQuizzes(session.user, classId);
  },
  operation: "quiz.list",
});
