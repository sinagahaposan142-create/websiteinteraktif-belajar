import { createApiHandler } from "@belajargratis/api";
import { createFlashcardDeckSchema, validate } from "@belajargratis/validation";

import { requirePermission } from "@/server/auth";
import { createFlashcardDeck, listMyDecks } from "@/server/ecosystem";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "flashcard:manage:own" });
    const input = validate(createFlashcardDeckSchema, await readJsonBody(request));
    return createFlashcardDeck(input, session.user);
  },
  operation: "flashcard.deck.create",
  successStatus: 201,
});

export const GET = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "flashcard:manage:own" });
    return listMyDecks(session.user);
  },
  operation: "flashcard.deck.list",
});
