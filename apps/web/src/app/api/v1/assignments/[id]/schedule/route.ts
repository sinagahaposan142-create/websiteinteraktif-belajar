import { createApiHandler } from "@belajargratis/api";
import { scheduleAssignmentSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { scheduleAssignment, type AssignmentDto } from "@/server/assignment";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<AssignmentDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "assignment:manage:own" });
      const input = validate(scheduleAssignmentSchema, await readJsonBody(req));
      return scheduleAssignment(id, input, session.user, getRequestContext(req));
    },
    operation: "assignment.schedule",
  })(request);
}
