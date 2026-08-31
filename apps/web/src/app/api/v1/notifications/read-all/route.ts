import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { markAllNotificationsRead } from "@/server/notification";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<{ readonly markedRead: number }>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "notification:read:self" });
    const markedRead = await markAllNotificationsRead(session.user);
    return { markedRead };
  },
  operation: "notification.read-all",
});
