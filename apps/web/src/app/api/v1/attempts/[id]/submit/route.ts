import { createApiHandler } from "@belajargratis/api";
import { submitAttemptSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { submitAttempt, type AttemptResultDto } from "@/server/quiz";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<AttemptResultDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "attempt:create:self" });
      const input = validate(submitAttemptSchema, await readJsonBody(req));
      return submitAttempt(id, input, session.user, getRequestContext(req));
    },
    operation: "attempt.submit",
  })(request);
}
