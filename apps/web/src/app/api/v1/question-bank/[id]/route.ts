import { createApiHandler } from "@belajargratis/api";
import { updateBankQuestionSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { deleteBankQuestion, updateBankQuestion, type BankQuestionDto } from "@/server/quiz";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<BankQuestionDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "question-bank:manage:own" });
      const input = validate(updateBankQuestionSchema, await readJsonBody(req));
      return updateBankQuestion(id, input, session.user, getRequestContext(req));
    },
    operation: "bank-question.update",
  })(request);
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<{ removed: true }>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "question-bank:manage:own" });
      await deleteBankQuestion(id, session.user, getRequestContext(req));
      return { removed: true };
    },
    operation: "bank-question.delete",
  })(request);
}
