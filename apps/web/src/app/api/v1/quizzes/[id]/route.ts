import { createApiHandler } from "@belajargratis/api";
import { updateQuizSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { getQuiz, updateQuiz, type QuizDto } from "@/server/quiz";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<QuizDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "quiz:read:member" });
      return getQuiz(id, session.user);
    },
    operation: "quiz.get",
  })(request);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<QuizDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "quiz:manage:own" });
      const input = validate(updateQuizSchema, await readJsonBody(req));
      return updateQuiz(id, input, session.user, getRequestContext(req));
    },
    operation: "quiz.update",
  })(request);
}
