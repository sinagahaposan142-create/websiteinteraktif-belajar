import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { getParentAnalytics, type ParentAnalyticsDto } from "@/server/analytics";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<ParentAnalyticsDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "analytics:read:child" });
    return getParentAnalytics(session.user);
  },
  operation: "analytics.parent",
});
