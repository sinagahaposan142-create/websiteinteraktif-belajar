import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { getAdminAnalytics, type AdminAnalyticsDto } from "@/server/analytics";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<AdminAnalyticsDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "analytics:read:admin" });
    return getAdminAnalytics(session.user);
  },
  operation: "analytics.admin",
});
