import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { listMyNotifications, type NotificationListDto } from "@/server/notification";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<NotificationListDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "notification:read:self" });
    const unreadOnly = new URL(request.url).searchParams.get("unread") === "true";
    return listMyNotifications(session.user, unreadOnly);
  },
  operation: "notification.list",
});
