import { createApiHandler } from "@belajargratis/api";
import { addResourceSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { addResource, type ResourceDto } from "@/server/lesson";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<ResourceDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "lesson:manage:own" });
      const input = validate(addResourceSchema, await readJsonBody(req));
      return addResource(id, input, session.user, getRequestContext(req));
    },
    operation: "lesson.resource.add",
    successStatus: 201,
  })(request);
}
