import { createApiHandler } from "@belajargratis/api";
import { leaderboardQuerySchema, validate } from "@belajargratis/validation";

import { requirePermission } from "@/server/auth";
import { getLeaderboard, type LeaderboardEntryDto } from "@/server/gamification";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<LeaderboardEntryDto[]>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "gamification:read:self" });
    const params = new URL(request.url).searchParams;
    const query = validate(leaderboardQuerySchema, {
      classId: params.get("classId") ?? undefined,
      period: params.get("period") ?? undefined,
      scope: params.get("scope") ?? undefined,
    });
    return getLeaderboard(query, session.user);
  },
  operation: "gamification.leaderboard.read",
});
