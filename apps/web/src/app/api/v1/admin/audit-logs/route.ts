import { createApiHandler } from "@belajargratis/api";

import { requirePermission } from "@/server/auth";
import { listAuditLog } from "@/server/ecosystem";

export const dynamic = "force-dynamic";

/** Admin CMS: read the audit log (Phase 3 AuditLog surfaced for governance). */
export const GET = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "audit:read:any" });
    const limit = Number(new URL(request.url).searchParams.get("limit") ?? "100");
    return listAuditLog(session.user, Number.isFinite(limit) ? limit : 100);
  },
  operation: "admin.audit-logs",
});
