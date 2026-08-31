import { createApiHandler } from "@belajargratis/api";
import { AppError } from "@belajargratis/utils";
import { createCategorySchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { createCategory, listCategories, type CategoryDto } from "@/server/subject";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<CategoryDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "subject:manage:any" });
    const input = validate(createCategorySchema, await readJsonBody(request));
    return createCategory(input, session.user, getRequestContext(request));
  },
  operation: "category.create",
  successStatus: 201,
});

export const GET = createApiHandler<CategoryDto[]>({
  handler: async (request) => {
    await requirePermission(request, { permission: "subject:read:any" });
    const topicId = new URL(request.url).searchParams.get("topicId");
    if (!topicId) {
      throw new AppError("A topicId query parameter is required.", {
        code: "BAD_REQUEST",
        expose: true,
        statusCode: 400,
      });
    }
    return listCategories(topicId);
  },
  operation: "category.list",
});
