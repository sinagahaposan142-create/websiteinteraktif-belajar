import { createApiHandler } from "@belajargratis/api";

import { getRequestContext, requirePermission } from "@/server/auth";
import { startAttempt, type ServedQuizDto } from "@/server/quiz";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<ServedQuizDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "attempt:create:self" });
      return startAttempt(id, session.user, getRequestContext(req));
    },
    operation: "attempt.start",
    successStatus: 201,
  })(request);
}
