import { createApiHandler } from "@belajargratis/api";
import { replyThreadSchema, validate } from "@belajargratis/validation";

import { requirePermission } from "@/server/auth";
import { listThreadPosts, replyToThread } from "@/server/ecosystem";
import { readJsonBody } from "@/server/http/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ threadId: string }> },
): Promise<Response> {
  const { threadId } = await context.params;
  return createApiHandler({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "discussion:participate:member" });
      const input = validate(replyThreadSchema, await readJsonBody(req));
      return replyToThread(threadId, input.body, session.user);
    },
    operation: "discussion.post.create",
    successStatus: 201,
  })(request);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ threadId: string }> },
): Promise<Response> {
  const { threadId } = await context.params;
  return createApiHandler({
    handler: async (req) => {
      const session = await requirePermission(req, { permission: "discussion:participate:member" });
      return listThreadPosts(threadId, session.user);
    },
    operation: "discussion.post.list",
  })(request);
}
