import { createApiHandler } from "@belajargratis/api";
import { createClassSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { createClass, listOwnClasses, type ClassDto } from "@/server/class";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<ClassDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "class:manage:own" });
    const input = validate(createClassSchema, await readJsonBody(request));
    return createClass(input, session.user, getRequestContext(request));
  },
  operation: "class.create",
  successStatus: 201,
});

export const GET = createApiHandler<ClassDto[]>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "class:manage:own" });
    return listOwnClasses(session.user);
  },
  operation: "class.list",
});
