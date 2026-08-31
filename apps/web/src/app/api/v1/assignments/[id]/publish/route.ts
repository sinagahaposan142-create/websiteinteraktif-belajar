import { createApiHandler } from "@belajargratis/api";

import { getRequestContext, requirePermission } from "@/server/auth";
import { publishAssignment, type AssignmentDto } from "@/server/assignment";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<AssignmentDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "assignment:manage:own" });
      return publishAssignment(id, session.user, getRequestContext(req));
    },
    operation: "assignment.publish",
  })(request);
}
