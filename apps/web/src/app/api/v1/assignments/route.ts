import { createApiHandler } from "@belajargratis/api";
import { AppError } from "@belajargratis/utils";
import { createAssignmentSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { createAssignment, listClassAssignments, type AssignmentDto } from "@/server/assignment";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<AssignmentDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "assignment:manage:own" });
    const input = validate(createAssignmentSchema, await readJsonBody(request));
    return createAssignment(input, session.user, getRequestContext(request));
  },
  operation: "assignment.create",
  successStatus: 201,
});

export const GET = createApiHandler<AssignmentDto[]>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "assignment:read:member" });
    const classId = new URL(request.url).searchParams.get("classId");
    if (!classId) {
      throw new AppError("A classId query parameter is required.", {
        code: "BAD_REQUEST",
        expose: true,
        statusCode: 400,
      });
    }
    return listClassAssignments(classId, session.user);
  },
  operation: "assignment.list",
});
