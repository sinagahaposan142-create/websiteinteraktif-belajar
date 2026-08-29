export interface ApplicationHealth {
  readonly service: string;
  readonly status: "ok";
  readonly timestamp: string;
  readonly version: string;
}

export interface DatabaseHealth {
  readonly latencyMs: number;
  readonly status: "connected";
}
