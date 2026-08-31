import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { getMyHistory, type LedgerEntryDto } from "@/server/gamification";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<LedgerEntryDto[]>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "gamification:read:self" });
    return getMyHistory(session.user);
  },
  operation: "gamification.history.read",
});
