import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { practiceDeck } from "@/server/ecosystem";

export const dynamic = "force-dynamic";

/** Practice mode: study a deck's cards. Owner-only (enforced in the service). */
export async function GET(
  request: Request,
  context: { params: Promise<{ deckId: string }> },
): Promise<Response> {
  const { deckId } = await context.params;
  return createApiHandler({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "flashcard:manage:own" });
      return practiceDeck(deckId, session.user);
    },
    operation: "flashcard.practice",
  })(request);
}
