/**
 * Entrypoint for the standalone realtime service.
 *
 * This is a LONG-RUNNING Node process and is deployed SEPARATELY from the Next
 * app (Render/Railway/Fly/any Node host) — Vercel serverless cannot hold a
 * persistent Socket.IO server open. It wires the production dependencies (system
 * clock, database-backed repository + host auth) and listens on the configured
 * port. See docs/06-LIVE-QUIZ.md for the split-deployment rationale.
 */
import { SystemClock } from "@belajargratis/live-quiz";
import { getLogger } from "@belajargratis/logger";

import { databaseResolveHost } from "./auth";
import { loadRealtimeConfig, resolveCorsOrigin } from "./config";
import { databaseRepository } from "./repository";
import { createRealtimeServer } from "./server";

function main(): void {
  const config = loadRealtimeConfig();
  const logger = getLogger().child({ service: "realtime" });

  const server = createRealtimeServer({
    clock: new SystemClock(),
    cors: { origin: resolveCorsOrigin(config) },
    logger,
    repository: databaseRepository,
    resolveHost: databaseResolveHost,
  });

  server.httpServer.listen(config.REALTIME_PORT, config.REALTIME_HOST, () => {
    logger.info(
      { host: config.REALTIME_HOST, port: config.REALTIME_PORT },
      "Realtime live-quiz server listening",
    );
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, "Shutting down realtime server");
    void server.close().then(() => {
      process.exit(0);
    });
  };

  process.on("SIGINT", () => {
    shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    shutdown("SIGTERM");
  });
}

main();
