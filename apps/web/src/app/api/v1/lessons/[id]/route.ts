import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { getLesson, type LessonDto } from "@/server/lesson";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<LessonDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "lesson:read:member" });
      return getLesson(id, session.user);
    },
    operation: "lesson.get",
  })(request);
}
