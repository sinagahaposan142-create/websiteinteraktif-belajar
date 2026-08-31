import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { getTeacherClassAnalytics, type TeacherAnalyticsDto } from "@/server/analytics";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ classId: string }> },
): Promise<Response> {
  const { classId } = await context.params;
  return createApiHandler<TeacherAnalyticsDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "analytics:read:class" });
      return getTeacherClassAnalytics(classId, session.user);
    },
    operation: "analytics.teacher.class",
  })(request);
}
