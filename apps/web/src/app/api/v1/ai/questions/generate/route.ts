import { createApiHandler } from "@belajargratis/api";
import { generateQuestionsSchema, validate } from "@belajargratis/validation";

import { generateQuestions, type GenerateQuestionsResponse } from "@/server/ai";
import { requirePermission } from "@/server/auth";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

/**
 * Teacher generates question PREVIEWS. This never publishes: it returns
 * validated previews for the teacher to preview/edit/regenerate/accept/reject.
 * Accepting a question is a separate, explicit call to POST /question-bank.
 */
export const POST = createApiHandler<GenerateQuestionsResponse>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "ai:generate:own" });
    const input = validate(generateQuestionsSchema, await readJsonBody(request));
    return generateQuestions(input, session.user);
  },
  operation: "ai.questions.generate",
});
