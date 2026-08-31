import { createApiHandler } from "@belajargratis/api";
import { AppError } from "@belajargratis/utils";
import { postAnnouncementSchema, validate } from "@belajargratis/validation";

import { requirePermission } from "@/server/auth";
import { listClassAnnouncements, postAnnouncement } from "@/server/ecosystem";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "announcement:manage:own" });
    const input = validate(postAnnouncementSchema, await readJsonBody(request));
    return postAnnouncement(input, session.user);
  },
  operation: "announcement.create",
  successStatus: 201,
});

export const GET = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "announcement:read:member" });
    const classId = new URL(request.url).searchParams.get("classId");
    if (!classId) {
      throw new AppError("A classId query parameter is required.", {
        code: "BAD_REQUEST",
        expose: true,
        statusCode: 400,
      });
    }
    return listClassAnnouncements(classId, session.user);
  },
  operation: "announcement.list",
});
