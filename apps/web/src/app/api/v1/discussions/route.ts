import { createApiHandler } from "@belajargratis/api";
import { AppError } from "@belajargratis/utils";
import { startThreadSchema, validate } from "@belajargratis/validation";

import { requirePermission } from "@/server/auth";
import { listClassThreads, startThread } from "@/server/ecosystem";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, {
      permission: "discussion:participate:member",
    });
    const input = validate(startThreadSchema, await readJsonBody(request));
    return startThread(input, session.user);
  },
  operation: "discussion.thread.create",
  successStatus: 201,
});

export const GET = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, {
      permission: "discussion:participate:member",
    });
    const classId = new URL(request.url).searchParams.get("classId");
    if (!classId) {
      throw new AppError("A classId query parameter is required.", {
        code: "BAD_REQUEST",
        expose: true,
        statusCode: 400,
      });
    }
    return listClassThreads(classId, session.user);
  },
  operation: "discussion.thread.list",
});
