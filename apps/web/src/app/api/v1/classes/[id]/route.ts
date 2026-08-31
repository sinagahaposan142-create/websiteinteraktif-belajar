import { createApiHandler } from "@belajargratis/api";
import { updateClassSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { updateClass, type ClassDto } from "@/server/class";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<ClassDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "class:manage:own" });
      const input = validate(updateClassSchema, await readJsonBody(req));
      return updateClass(id, input, session.user, getRequestContext(req));
    },
    operation: "class.update",
  })(request);
}
