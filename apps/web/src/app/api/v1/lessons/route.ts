import { createApiHandler } from "@belajargratis/api";
import { AppError } from "@belajargratis/utils";
import { createLessonSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { createLesson, listClassLessons, type LessonDto } from "@/server/lesson";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<LessonDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "lesson:manage:own" });
    const input = validate(createLessonSchema, await readJsonBody(request));
    return createLesson(input, session.user, getRequestContext(request));
  },
  operation: "lesson.create",
  successStatus: 201,
});

export const GET = createApiHandler<LessonDto[]>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "lesson:read:member" });
    const classId = new URL(request.url).searchParams.get("classId");
    if (!classId) {
      throw new AppError("A classId query parameter is required.", {
        code: "BAD_REQUEST",
        expose: true,
        statusCode: 400,
      });
    }
    return listClassLessons(classId, session.user);
  },
  operation: "lesson.list",
});
