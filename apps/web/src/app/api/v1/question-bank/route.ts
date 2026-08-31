import { createApiHandler } from "@belajargratis/api";
import {
  createBankQuestionSchema,
  listBankQuestionsQuerySchema,
  validate,
} from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { createBankQuestion, listBankQuestions, type BankQuestionDto } from "@/server/quiz";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<BankQuestionDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "question-bank:manage:own" });
    const input = validate(createBankQuestionSchema, await readJsonBody(request));
    return createBankQuestion(input, session.user, getRequestContext(request));
  },
  operation: "bank-question.create",
  successStatus: 201,
});

export const GET = createApiHandler<BankQuestionDto[]>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "question-bank:manage:own" });
    const params = new URL(request.url).searchParams;
    const query = validate(listBankQuestionsQuerySchema, {
      difficulty: params.get("difficulty") ?? undefined,
      includeArchived: params.get("includeArchived") === "true",
      search: params.get("search") ?? undefined,
      subjectId: params.get("subjectId") ?? undefined,
      tag: params.get("tag") ?? undefined,
      topicId: params.get("topicId") ?? undefined,
    });
    return listBankQuestions(query, session.user);
  },
  operation: "bank-question.list",
});
