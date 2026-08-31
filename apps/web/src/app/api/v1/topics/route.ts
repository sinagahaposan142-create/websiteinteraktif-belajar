import { createApiHandler } from "@belajargratis/api";
import { AppError } from "@belajargratis/utils";
import { createTopicSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { createTopic, listTopics, type TopicDto } from "@/server/subject";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<TopicDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "subject:manage:any" });
    const input = validate(createTopicSchema, await readJsonBody(request));
    return createTopic(input, session.user, getRequestContext(request));
  },
  operation: "topic.create",
  successStatus: 201,
});

export const GET = createApiHandler<TopicDto[]>({
  handler: async (request) => {
    await requirePermission(request, { permission: "subject:read:any" });
    const subjectId = new URL(request.url).searchParams.get("subjectId");
    if (!subjectId) {
      throw new AppError("A subjectId query parameter is required.", {
        code: "BAD_REQUEST",
        expose: true,
        statusCode: 400,
      });
    }
    return listTopics(subjectId);
  },
  operation: "topic.list",
});
