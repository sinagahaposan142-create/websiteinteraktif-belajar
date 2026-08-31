import { createApiHandler } from "@belajargratis/api";

import { getRequestContext, requirePermission } from "@/server/auth";
import { leaveClass } from "@/server/class";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<{ left: true }>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "enrollment:join" });
      await leaveClass(id, session.user, getRequestContext(req));
      return { left: true };
    },
    operation: "class.leave",
  })(request);
}
