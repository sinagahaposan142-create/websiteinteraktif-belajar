import { createApiHandler } from "@belajargratis/api";

import { getDatabaseHealth } from "@/services/health.service";

export const dynamic = "force-dynamic";

export const GET = createApiHandler({
  handler: getDatabaseHealth,
  operation: "health.database",
});
