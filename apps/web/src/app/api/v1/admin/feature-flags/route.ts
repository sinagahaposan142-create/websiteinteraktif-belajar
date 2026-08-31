import { createApiHandler } from "@belajargratis/api";
import { setFeatureFlagSchema, validate } from "@belajargratis/validation";

import { requirePermission } from "@/server/auth";
import { listFeatureFlags, setFeatureFlag } from "@/server/ecosystem";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const GET = createApiHandler({
  handler: async (request) => {
    await requirePermission(request, { permission: "feature-flag:manage:any" });
    return listFeatureFlags();
  },
  operation: "feature-flag.list",
});

export const PUT = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "feature-flag:manage:any" });
    const input = validate(setFeatureFlagSchema, await readJsonBody(request));
    return setFeatureFlag(input, session.user);
  },
  operation: "feature-flag.set",
});
