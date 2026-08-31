import { createApiHandler } from "@belajargratis/api";
import { addStudentSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import { addStudent, listMembers, type ClassMemberDto } from "@/server/class";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<ClassMemberDto[]>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "class:read:member" });
      return listMembers(id, session.user);
    },
    operation: "class.members.list",
  })(request);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<ClassMemberDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "class:manage:own" });
      const input = validate(addStudentSchema, await readJsonBody(req));
      return addStudent(id, input, session.user, getRequestContext(req));
    },
    operation: "class.members.add",
    successStatus: 201,
  })(request);
}
