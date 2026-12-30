export type WeatherKitErrorCode =
  /** Neither the native module nor a usable REST configuration is available. */
  | "ERR_WEATHER_NOT_CONFIGURED"
  | "ERR_WEATHER_INVALID_ARGUMENT"
  /** Missing entitlement or capability (native), or a rejected token (REST). */
  | "ERR_WEATHER_UNAUTHORIZED"
  | "ERR_WEATHER_RATE_LIMITED"
  | "ERR_WEATHER_NETWORK"
  | "ERR_WEATHER_TIMEOUT"
  /** The server answered with another error status, see `status`. */
  | "ERR_WEATHER_REQUEST_FAILED"
  | "ERR_WEATHER_INVALID_RESPONSE"
  | "ERR_WEATHER_UNKNOWN";

export class WeatherKitError extends Error {
  readonly code: WeatherKitErrorCode;
  /** HTTP status, only for REST errors. */
  readonly status?: number;
  readonly cause?: unknown;

  constructor(
    code: WeatherKitErrorCode,
    message: string,
    details: { status?: number; cause?: unknown } = {},
  ) {
    super(message);
    this.name = "WeatherKitError";
    this.code = code;
    this.status = details.status;
    this.cause = details.cause;
  }
}

const NATIVE_CODES: readonly string[] = [
  "ERR_WEATHER_UNAUTHORIZED",
  "ERR_WEATHER_NETWORK",
  "ERR_WEATHER_TIMEOUT",
] satisfies WeatherKitErrorCode[];

/** Gives errors thrown by the native module the same shape as REST errors. */
export function fromNativeError(error: unknown): WeatherKitError {
  if (error instanceof WeatherKitError) return error;
  const { code, message } = (error ?? {}) as {
    code?: string;
    message?: string;
  };
  return new WeatherKitError(
    code && NATIVE_CODES.includes(code)
      ? (code as WeatherKitErrorCode)
      : "ERR_WEATHER_UNKNOWN",
    message ?? String(error),
    { cause: error },
  );
}
