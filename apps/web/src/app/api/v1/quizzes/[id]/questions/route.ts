import { createApiHandler } from "@belajargratis/api";
import {
  addQuizQuestionSchema,
  reorderQuizQuestionsSchema,
  validate,
} from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import {
  addQuizQuestion,
  listQuizQuestions,
  reorderQuizQuestions,
  type QuizQuestionDto,
} from "@/server/quiz";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<QuizQuestionDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "quiz:manage:own" });
      const input = validate(addQuizQuestionSchema, await readJsonBody(req));
      return addQuizQuestion(id, input, session.user, getRequestContext(req));
    },
    operation: "quiz.question.add",
    successStatus: 201,
  })(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<QuizQuestionDto[]>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "quiz:manage:own" });
      return listQuizQuestions(id, session.user);
    },
    operation: "quiz.question.list",
  })(request);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<QuizQuestionDto[]>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "quiz:manage:own" });
      const input = validate(reorderQuizQuestionsSchema, await readJsonBody(req));
      return reorderQuizQuestions(id, input, session.user);
    },
    operation: "quiz.question.reorder",
  })(request);
}
