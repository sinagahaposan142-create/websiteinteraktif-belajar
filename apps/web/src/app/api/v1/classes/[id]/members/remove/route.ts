import { createApiHandler } from "@belajargratis/api";
import { removeStudentSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { removeStudent } from "@/server/class";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<{ removed: true }>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "class:manage:own" });
      const input = validate(removeStudentSchema, await readJsonBody(req));
      await removeStudent(id, input, session.user, getRequestContext(req));
      return { removed: true };
    },
    operation: "class.members.remove",
  })(request);
}
