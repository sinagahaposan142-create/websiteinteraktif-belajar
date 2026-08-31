import { createApiHandler } from "@belajargratis/api";
import { createSubjectSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { createSubject, listSubjects, type SubjectDto } from "@/server/subject";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler<SubjectDto>({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "subject:manage:any" });
    const input = validate(createSubjectSchema, await readJsonBody(request));
    return createSubject(input, session.user, getRequestContext(request));
  },
  operation: "subject.create",
  successStatus: 201,
});

export const GET = createApiHandler<SubjectDto[]>({
  handler: async (request) => {
    await requirePermission(request, { permission: "subject:read:any" });
    return listSubjects();
  },
  operation: "subject.list",
});
