import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { listMyCalendar, type CalendarEventDto } from "@/server/calendar";
import { listAccessibleClassIds } from "@/server/calendar/access";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<CalendarEventDto[]>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "calendar:read:member" });
    const params = new URL(request.url).searchParams;
    const now = Date.now();
    const from = params.get("from")
      ? new Date(params.get("from") as string)
      : new Date(now - 7 * 86_400_000);
    const to = params.get("to")
      ? new Date(params.get("to") as string)
      : new Date(now + 30 * 86_400_000);
    const classIds = await listAccessibleClassIds(session.user);
    return listMyCalendar(session.user, from, to, classIds);
  },
  operation: "calendar.list",
});
