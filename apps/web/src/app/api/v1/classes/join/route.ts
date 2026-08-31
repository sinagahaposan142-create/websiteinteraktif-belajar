import { createApiHandler } from "@belajargratis/api";
import { joinClassSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { joinClass, type ClassMemberDto } from "@/server/class";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<ClassMemberDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "enrollment:join" });
    const input = validate(joinClassSchema, await readJsonBody(request));
    return joinClass(input, session.user, getRequestContext(request));
  },
  operation: "class.join",
  successStatus: 201,
});
