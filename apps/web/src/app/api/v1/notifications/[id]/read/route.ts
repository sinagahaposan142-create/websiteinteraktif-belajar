import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { markNotificationRead } from "@/server/notification";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<{ readonly read: true }>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "notification:read:self" });
      await markNotificationRead(id, session.user);
      return { read: true };
    },
    operation: "notification.read",
  })(request);
}
