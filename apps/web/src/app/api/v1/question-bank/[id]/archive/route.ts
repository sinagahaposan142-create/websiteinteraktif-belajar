import { createApiHandler } from "@belajargratis/api";

import { getRequestContext, requirePermission } from "@/server/auth";
import { archiveBankQuestion, type BankQuestionDto } from "@/server/quiz";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<BankQuestionDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "question-bank:manage:own" });
      return archiveBankQuestion(id, session.user, getRequestContext(req));
    },
    operation: "bank-question.archive",
  })(request);
}
