import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { generateJoinQr, type JoinQrDto } from "@/server/class";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<JoinQrDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "class:manage:own" });
      return generateJoinQr(id, session.user);
    },
    operation: "class.qr",
  })(request);
}
