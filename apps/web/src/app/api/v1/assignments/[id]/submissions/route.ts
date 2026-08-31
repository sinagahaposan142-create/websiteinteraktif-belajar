import { createApiHandler } from "@belajargratis/api";
import { submitAssignmentSchema, validate } from "@belajargratis/validation";

import { getRequestContext, requirePermission } from "@/server/auth";
import {
  getSubmissionStatus,
  submitAssignment,
  type SubmissionDto,
  type SubmissionStatusDto,
} from "@/server/assignment";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<SubmissionDto>({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "submission:create:self" });
      const input = validate(submitAssignmentSchema, await readJsonBody(req));
      return submitAssignment(id, input, session.user, getRequestContext(req));
    },
    operation: "assignment.submit",
    successStatus: 201,
  })(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  return createApiHandler<SubmissionStatusDto>({
    handler: async (req) => {
      // Coarse gate: both the owning teacher (assignment:read:member) and
      // students (also assignment:read:member) may reach this handler; the
      // service decides whether to return all submissions or just the caller's.
      const session = await requirePermission(req, { permission: "assignment:read:member" });
      return getSubmissionStatus(id, session.user);
    },
    operation: "assignment.submissions.list",
  })(request);
}
