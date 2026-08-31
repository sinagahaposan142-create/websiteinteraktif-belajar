import { createApiHandler } from "@belajargratis/api";
import { updateAssignmentSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { getAssignment, updateAssignment, type AssignmentDto } from "@/server/assignment";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<AssignmentDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "assignment:read:member" });
      return getAssignment(id, session.user);
    },
    operation: "assignment.get",
  })(request);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<AssignmentDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "assignment:manage:own" });
      const input = validate(updateAssignmentSchema, await readJsonBody(req));
      return updateAssignment(id, input, session.user, getRequestContext(req));
    },
    operation: "assignment.update",
  })(request);
}
