import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { getStudentAnalytics, type StudentAnalyticsDto } from "@/server/analytics";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<StudentAnalyticsDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "analytics:read:self" });
    return getStudentAnalytics(session.user.id, session.user);
  },
  operation: "analytics.student.me",
});
