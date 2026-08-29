import { getApplicationEnv } from "@belajargratis/config";
import pino, { type DestinationStream, type Logger, type LoggerOptions } from "pino";

const redactedPaths = [
  "password",
  "token",
  "authorization",
  "req.headers.authorization",
  "request.headers.authorization",
];

let sharedLogger: Logger | undefined;

export function createLogger(
  environment: NodeJS.ProcessEnv = process.env,
  destination?: DestinationStream,
): Logger {
  const env = getApplicationEnv(environment);
  const options: LoggerOptions = {
    base: {
      environment: env.NODE_ENV,
      service: env.APP_NAME,
    },
    level: env.LOG_LEVEL,
    redact: {
      paths: redactedPaths,
      censor: "[REDACTED]",
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  };

  return destination ? pino(options, destination) : pino(options);
}

export function getLogger(): Logger {
  if (sharedLogger) {
    return sharedLogger;
  }

  try {
    sharedLogger = createLogger();
  } catch (err) {
    sharedLogger = pino({ level: "error" });
    sharedLogger.error({ err }, "Invalid logger configuration; using safe fallback logger");
  }

  return sharedLogger;
}

export type { Logger };
