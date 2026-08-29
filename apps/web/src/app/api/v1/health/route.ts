import { createApiHandler } from "@belajargratis/api";

import { getApplicationHealth } from "@/services/health.service";

export const dynamic = "force-dynamic";

export const GET = createApiHandler({
  handler: getApplicationHealth,
  operation: "health.application",
});
