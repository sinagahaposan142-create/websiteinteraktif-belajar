import { createApiHandler } from "@belajargratis/api";
import { toggleClassLeaderboardSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { setClassLeaderboard } from "@/server/gamification";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

interface ClassLeaderboardToggleDto {
  readonly classId: string;
  readonly leaderboardEnabled: boolean;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<ClassLeaderboardToggleDto>({
    handler: async (req) => {
      const session = await requirePermission(req, {
        permission: "gamification:leaderboard:manage:own",
      });
      const input = validate(toggleClassLeaderboardSchema, await readJsonBody(req));
      return setClassLeaderboard(id, input, session.user, getRequestContext(req));
    },
    operation: "gamification.leaderboard.toggle",
  })(request);
}
