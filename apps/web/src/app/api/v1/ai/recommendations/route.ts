import { createApiHandler } from "@belajargratis/api";

import { recommendForStudent, type RecommendationResponse } from "@/server/ai";
import { requirePermission } from "@/server/auth";

export const dynamic = "force-dynamic";

/** A learner requests AI learning recommendations derived from their own data. */
export const GET = createApiHandler<RecommendationResponse>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "ai:recommend:self" });
    return recommendForStudent(session.user.id, session.user);
  },
  operation: "ai.recommendations",
});
