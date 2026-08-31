import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { getMyProfile, type ProfileDto } from "@/server/gamification";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<ProfileDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "gamification:read:self" });
    return getMyProfile(session.user);
  },
  operation: "gamification.profile.read",
});
