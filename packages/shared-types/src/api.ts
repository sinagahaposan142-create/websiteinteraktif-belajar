export type ErrorCode =
  | "BAD_REQUEST"
  | "CONFLICT"
  | "DATABASE_UNAVAILABLE"
  | "FORBIDDEN"
  | "INTERNAL_ERROR"
  | "NOT_FOUND"
  | "UNAUTHORIZED"
  | "VALIDATION_ERROR";

export interface ApiMetadata {
  readonly requestId: string;
  readonly timestamp: string;
}

export interface ApiSuccess<T> {
  readonly success: true;
  readonly data: T;
  readonly meta: ApiMetadata;
}

export interface ApiErrorDetail {
  readonly field?: string;
  readonly message: string;
}

export interface ApiFailure {
  readonly success: false;
  readonly error: {
    readonly code: ErrorCode;
    readonly message: string;
    readonly details?: readonly ApiErrorDetail[];
  };
  readonly meta: ApiMetadata;
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
