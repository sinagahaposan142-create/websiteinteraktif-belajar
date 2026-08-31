import { createApiHandler } from "@belajargratis/api";
import { markProgressSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { recordProgress, type LessonProgressDto } from "@/server/lesson";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<LessonProgressDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "lesson:progress:self" });
      const input = validate(markProgressSchema, await readJsonBody(req));
      return recordProgress(id, input, session.user, getRequestContext(req));
    },
    operation: "lesson.progress",
  })(request);
}
