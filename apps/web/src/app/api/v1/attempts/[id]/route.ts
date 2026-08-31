import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { getAttemptResult, type AttemptResultDto } from "@/server/quiz";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<AttemptResultDto>({
    handler: async (req) => {
      // Coarse gate: both the owning student and the quiz's teacher hold
      // attempt:read:self; the service enforces the fine-grained access.
      const session = await requirePermission(req, { permission: "attempt:read:self" });
      return getAttemptResult(id, session.user);
    },
    operation: "attempt.result",
  })(request);
}
