import { createApiHandler } from "@belajargratis/api";
import type { AuthSession } from "@belajargratis/shared-types";

import { requireSession } from "@/server/auth";

export const dynamic = "force-dynamic";

export const GET = createApiHandler<AuthSession>({
  handler: (request) => requireSession(request),
  operation: "auth.session",
});
