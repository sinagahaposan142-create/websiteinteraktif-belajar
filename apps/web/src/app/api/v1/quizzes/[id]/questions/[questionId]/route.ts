import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { removeQuizQuestion } from "@/server/quiz";

export const dynamic = "force-dynamic";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string; questionId: string }> },
): Promise<Response> {
  const { id, questionId } = await context.params;
  return createApiHandler<{ removed: true }>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "quiz:manage:own" });
      await removeQuizQuestion(id, questionId, session.user);
      return { removed: true };
    },
    operation: "quiz.question.remove",
  })(request);
}
