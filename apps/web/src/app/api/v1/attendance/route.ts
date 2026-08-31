import { createApiHandler } from "@belajargratis/api";
import { recordAttendanceSchema, validate } from "@belajargratis/validation";

import { requirePermission } from "@/server/auth";
import { getAttendanceSummary, recordClassAttendance } from "@/server/ecosystem";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

/** Teacher records attendance for a class session. */
export const POST = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "attendance:manage:own" });
    const input = validate(recordAttendanceSchema, await readJsonBody(request));
    return recordClassAttendance(input, session.user);
  },
  operation: "attendance.record",
  successStatus: 201,
});

/** A student reads their own attendance summary (also surfaced to parents). */
export const GET = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "attendance:read:self" });
    return getAttendanceSummary(session.user.id);
  },
  operation: "attendance.summary",
});
