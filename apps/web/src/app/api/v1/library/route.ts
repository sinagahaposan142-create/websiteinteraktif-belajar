import { createApiHandler } from "@belajargratis/api";
import { addLibraryResourceSchema, validate } from "@belajargratis/validation";

import { requirePermission } from "@/server/auth";
import { addLibraryResource, listLibrary } from "@/server/ecosystem";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export const POST = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "library:manage:own" });
    const input = validate(addLibraryResourceSchema, await readJsonBody(request));
    return addLibraryResource(input, session.user);
  },
  operation: "library.create",
  successStatus: 201,
});

export const GET = createApiHandler({
  handler: async (request) => {
    const session = await requirePermission(request, { permission: "library:read:member" });
    const params = new URL(request.url).searchParams;
    return listLibrary(
      {
        classId: params.get("classId") ?? undefined,
        subjectId: params.get("subjectId") ?? undefined,
        topicId: params.get("topicId") ?? undefined,
      },
      session.user,
    );
  },
  operation: "library.list",
});
