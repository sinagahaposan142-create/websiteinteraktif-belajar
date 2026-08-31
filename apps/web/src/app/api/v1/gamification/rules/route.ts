import { createApiHandler } from "@belajargratis/api";
import { updateXpRuleSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { listRules, updateRule, type XpRuleDto } from "@/server/gamification";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<XpRuleDto[]>({
  handler: async (request) => {
    await requirePermission(request, { permission: "gamification:rules:manage:any" });
    return listRules();
  },
  operation: "gamification.rules.list",
});

export const PATCH = createApiHandler<XpRuleDto>({
  handler: async (request) => {
    const session = await requirePermission(request, {
      permission: "gamification:rules:manage:any",
    });
    const input = validate(updateXpRuleSchema, await readJsonBody(request));
    return updateRule(input, session.user, getRequestContext(request));
  },
  operation: "gamification.rules.update",
});
