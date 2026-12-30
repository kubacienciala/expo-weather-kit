import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

import type {
  CurrentWeather,
  DateRange,
  WeatherAttribution,
  WeatherKitConfig,
  WeatherOptions,
  WeatherProvider,
  WeatherQueryResult,
} from "./ExpoWeatherKit.types";
import { fromNativeError, WeatherKitError } from "./WeatherKitError";
import { WeatherKitRestClient } from "./WeatherKitRestClient";

type NativeWeatherKit = {
  getWeatherQuery(options: WeatherOptions): Promise<WeatherQueryResult>;
  getWeatherAttribution(): Promise<WeatherAttribution>;
};

const isWeb = Platform.OS === "web";
// Optional: missing on Android, web and in Expo Go, where REST takes over.
const native = isWeb
  ? null
  : requireOptionalNativeModule<NativeWeatherKit>("ExpoWeatherKit");

let config: WeatherKitConfig = {};
let restClient = new WeatherKitRestClient({}, isWeb);

/** Sets the provider and REST options. Call it once, before the first request. */
export function configure(next: WeatherKitConfig): void {
  config = next;
  restClient = new WeatherKitRestClient(next.rest ?? {}, isWeb);
}

/** Tells which provider requests will use with the current configuration. */
export function getProvider(): WeatherProvider {
  const { provider = "auto" } = config;
  return provider === "auto" ? (native ? "native" : "rest") : provider;
}

/** Fetches current conditions. */
export async function getCurrentWeather(
  latitude: number,
  longitude: number,
): Promise<CurrentWeather> {
  const { current } = await getWeatherQuery({
    latitude,
    longitude,
    current: true,
  });
  if (!current) {
    throw new WeatherKitError(
      "ERR_WEATHER_INVALID_RESPONSE",
      "The weather service returned no current conditions for this location.",
    );
  }
  return current;
}

/** Fetches only the data sets enabled in `options`. */
export async function getWeatherQuery(
  options: WeatherOptions,
): Promise<WeatherQueryResult> {
  assertCoordinate("latitude", options.latitude, 90);
  assertCoordinate("longitude", options.longitude, 180);
  assertRange("hourlyRange", options.hourlyRange);
  assertRange("dailyRange", options.dailyRange);

  if (getProvider() === "rest") return restClient.query(options);
  return callNative((module) => module.getWeatherQuery(options));
}

/**
 * Fetches the Apple Weather mark and legal links. Apple requires apps that show WeatherKit data to
 * display them.
 */
export async function getWeatherAttribution(): Promise<WeatherAttribution> {
  if (getProvider() === "rest") return restClient.attribution();
  return callNative((module) => module.getWeatherAttribution());
}

async function callNative<T>(
  call: (module: NativeWeatherKit) => Promise<T>,
): Promise<T> {
  if (!native) {
    throw new WeatherKitError(
      "ERR_WEATHER_NOT_CONFIGURED",
      "The native WeatherKit module is not in this build. Rebuild the app, or use the REST provider.",
    );
  }
  try {
    return await call(native);
  } catch (error) {
    throw fromNativeError(error);
  }
}

function assertCoordinate(name: string, value: number, limit: number): void {
  if (!Number.isFinite(value) || Math.abs(value) > limit) {
    throw new WeatherKitError(
      "ERR_WEATHER_INVALID_ARGUMENT",
      `\`${name}\` must be a number between -${limit} and ${limit}, got ${value}.`,
    );
  }
}

function assertRange(name: string, range: DateRange | undefined): void {
  if (!range) return;
  if (
    !Number.isFinite(range.start) ||
    !Number.isFinite(range.end) ||
    range.start >= range.end
  ) {
    throw new WeatherKitError(
      "ERR_WEATHER_INVALID_ARGUMENT",
      `\`${name}\` needs \`start\` before \`end\`, both as Unix timestamps in seconds.`,
    );
  }
  // Year 5138 in seconds: anything above is a timestamp in milliseconds.
  if (range.end > 1e11) {
    throw new WeatherKitError(
      "ERR_WEATHER_INVALID_ARGUMENT",
      `\`${name}\` must be in seconds, not milliseconds. Divide \`Date.now()\` by 1000.`,
    );
  }
}

export default {
  configure,
  getProvider,
  getCurrentWeather,
  getWeatherQuery,
  getWeatherAttribution,
};
