import { createApiHandler } from "@belajargratis/api";
import { addSectionSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { addSection, type SectionDto } from "@/server/lesson";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<SectionDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "lesson:manage:own" });
      const input = validate(addSectionSchema, await readJsonBody(req));
      return addSection(id, input, session.user, getRequestContext(req));
    },
    operation: "lesson.section.add",
    successStatus: 201,
  })(request);
}
