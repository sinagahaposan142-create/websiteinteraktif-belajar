import { createApiHandler } from "@belajargratis/api";

import { getRequestContext, requirePermission } from "@/server/auth";
import { publishQuiz, type QuizDto } from "@/server/quiz";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<QuizDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "quiz:manage:own" });
      return publishQuiz(id, session.user, getRequestContext(req));
    },
    operation: "quiz.publish",
  })(request);
}
