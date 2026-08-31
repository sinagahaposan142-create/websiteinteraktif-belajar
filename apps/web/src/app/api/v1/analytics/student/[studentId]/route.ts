import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { getStudentAnalytics, type StudentAnalyticsDto } from "@/server/analytics";

export const dynamic = "force-dynamic";

/**
 * A specific student's analytics. The coarse gate lets teachers/parents/admins
 * reach the handler; the service enforces the fine-grained rule (teacher must
 * own a class the student is in, parent must be linked, admin allowed, student
 * only self) so student data never leaks to an unauthorized viewer.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ studentId: string }> },
): Promise<Response> {
  const { studentId } = await context.params;
  return createApiHandler<StudentAnalyticsDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "analytics:read:self" });
      return getStudentAnalytics(studentId, session.user);
    },
    operation: "analytics.student.byId",
  })(request);
}
