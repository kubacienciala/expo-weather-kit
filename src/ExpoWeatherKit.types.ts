/** Keeps autocomplete for known values while accepting codes Apple may add later. */
type OpenEnum<T extends string> = T | (string & {});

export type WeatherCondition = OpenEnum<
  | "blizzard"
  | "blowingDust"
  | "blowingSnow"
  | "breezy"
  | "clear"
  | "cloudy"
  | "drizzle"
  | "flurries"
  | "foggy"
  | "freezingDrizzle"
  | "freezingRain"
  | "frigid"
  | "hail"
  | "haze"
  | "heavyRain"
  | "heavySnow"
  | "hot"
  | "hurricane"
  | "isolatedThunderstorms"
  | "mostlyClear"
  | "mostlyCloudy"
  | "partlyCloudy"
  | "rain"
  | "scatteredThunderstorms"
  | "sleet"
  | "smoky"
  | "snow"
  | "strongStorms"
  | "sunFlurries"
  | "sunShowers"
  | "thunderstorms"
  | "tropicalStorm"
  | "windy"
  | "wintryMix"
>;

/** `precipitation` (type not specified) is only reported by the REST API. */
export type PrecipitationType = OpenEnum<
  "none" | "hail" | "mixed" | "rain" | "sleet" | "snow" | "precipitation"
>;

export type PressureTrend = OpenEnum<"rising" | "falling" | "steady">;

export type UVIndexCategory = OpenEnum<
  "low" | "moderate" | "high" | "veryHigh" | "extreme"
>;

export type AlertSeverity = OpenEnum<
  "minor" | "moderate" | "severe" | "extreme" | "unknown"
>;

export type AvailabilityKind = OpenEnum<
  "available" | "temporarilyUnavailable" | "unsupported" | "unknown"
>;

export type MoonPhase = OpenEnum<
  | "new"
  | "waxingCrescent"
  | "firstQuarter"
  | "waxingGibbous"
  | "full"
  | "waningGibbous"
  | "lastQuarter"
  | "waningCrescent"
>;

export type CompassDirection =
  | "north"
  | "northNortheast"
  | "northeast"
  | "eastNortheast"
  | "east"
  | "eastSoutheast"
  | "southeast"
  | "southSoutheast"
  | "south"
  | "southSouthwest"
  | "southwest"
  | "westSouthwest"
  | "west"
  | "westNorthwest"
  | "northwest"
  | "northNorthwest";

/** Fields shared by current conditions and hourly forecasts. */
type Conditions = {
  /** Always `°C`. */
  temperature: number;
  temperatureUnit: string;
  /** Feels-like temperature. */
  apparentTemperature: number;
  apparentTemperatureUnit: string;
  dewPoint?: number;
  dewPointUnit?: string;
  /** Stable, non-localized code, e.g. `mostlyCloudy`. Use it for logic and icons. */
  condition: WeatherCondition;
  /** Display text. Localized by the system on Apple platforms, English with REST. */
  conditionDescription: string;
  /** SF Symbol name. Derived from the condition with REST, which doesn't provide one. */
  symbolName: string;
  /** 0–1 */
  humidity: number;
  /** 0–1 */
  cloudCover?: number;
  isDaylight?: boolean;
  /** Sea-level pressure. Always `mbar`. */
  pressure: number;
  pressureUnit: string;
  pressureTrend?: PressureTrend;
  /** Always `m`. */
  visibility: number;
  visibilityUnit: string;
  uvIndex: number;
  uvIndexCategory: UVIndexCategory;
  /** Always `km/h`. */
  windSpeed: number;
  windSpeedUnit: string;
  /** Degrees the wind blows from. REST omits it when the direction is undefined. */
  windDirection?: number;
  windCompassDirection?: CompassDirection;
  windGust?: number;
  windGustUnit?: string;
};

export type CurrentWeather = Conditions & {
  /** ISO 8601 */
  date: string;
  /** Always `mm/h`. */
  precipitationIntensity: number;
  precipitationIntensityUnit: string;
};

export type HourWeather = Conditions & {
  /** Unix timestamp in seconds */
  date: number;
  precipitation: PrecipitationType;
  /** 0–1 */
  precipitationChance: number;
  /** Always `mm`. */
  precipitationAmount?: number;
  precipitationAmountUnit?: string;
};

/** Summary of a part of a day. */
export type DayPartWeather = {
  condition: WeatherCondition;
  conditionDescription: string;
  /** 0–1 */
  cloudCover: number;
  precipitation: PrecipitationType;
  /** 0–1 */
  precipitationChance: number;
  /** Always `mm`. */
  precipitationAmount: number;
  precipitationAmountUnit: string;
  snowfallAmount: number;
  snowfallAmountUnit: string;
  windSpeed: number;
  windSpeedUnit: string;
  windDirection?: number;
};

export type DayWeather = {
  /** Unix timestamp in seconds of the start of the day */
  date: number;
  /** Always `°C`. */
  high: number;
  highUnit: string;
  low: number;
  lowUnit: string;
  condition: WeatherCondition;
  conditionDescription: string;
  symbolName: string;
  precipitation: PrecipitationType;
  /** 0–1 */
  precipitationChance: number;
  /** Always `mm`. */
  precipitationAmount: number;
  precipitationAmountUnit: string;
  snowfallAmount: number;
  snowfallAmountUnit: string;
  /** Maximum UV index of the day */
  uvIndex: number;
  uvIndexCategory: UVIndexCategory;
  /** Sun and moon events are Unix timestamps in seconds, absent when they don't occur that day. */
  sunrise?: number;
  sunset?: number;
  solarNoon?: number;
  solarMidnight?: number;
  civilDawn?: number;
  civilDusk?: number;
  nauticalDawn?: number;
  nauticalDusk?: number;
  astronomicalDawn?: number;
  astronomicalDusk?: number;
  moonPhase: MoonPhase;
  moonrise?: number;
  moonset?: number;
  /** 7 AM – 7 PM. Requires iOS 18+ with the native provider. */
  daytimeForecast?: DayPartWeather;
  /** 7 PM – 7 AM. Requires iOS 18+ with the native provider. */
  overnightForecast?: DayPartWeather;
};

export type MinuteWeather = {
  /** Unix timestamp in seconds */
  date: number;
  precipitation: PrecipitationType;
  /** @deprecated Use `precipitation`. */
  precipitationDescription: string;
  /** 0–1 */
  precipitationChance: number;
  /** Always `mm/h`. */
  precipitationIntensity: number;
  precipitationIntensityUnit: string;
};

export type WeatherAlert = {
  summary: string;
  severity: AlertSeverity;
  source: string;
  detailsURL: string;
  region?: string;
};

export type WeatherAvailability = {
  alertAvailability: AvailabilityKind;
  minuteAvailability: AvailabilityKind;
};

export type WeatherAttribution = {
  serviceName: string;
  legalPageURL: string;
  /** Empty with REST and below iOS 16.4: link to `legalPageURL` instead. */
  legalAttributionText: string;
  /** Mark for dark backgrounds */
  combinedMarkDarkURL?: string;
  /** Mark for light backgrounds */
  combinedMarkLightURL?: string;
  squareMarkURL?: string;
};

export type DateRange = {
  /** Unix timestamp in seconds, inclusive */
  start: number;
  /** Unix timestamp in seconds, exclusive */
  end: number;
};

export type WeatherOptions = {
  latitude: number;
  longitude: number;
  current?: boolean;
  hourly?: boolean;
  daily?: boolean;
  /** Minute-by-minute precipitation for the next hour. Only in some regions. */
  minute?: boolean;
  alerts?: boolean;
  availability?: boolean;
  /** Implies `hourly`. */
  hourlyRange?: DateRange;
  /** Implies `daily`. */
  dailyRange?: DateRange;
  /**
   * ISO 3166-1 alpha-2 code of the country the coordinates are in. REST needs it for `alerts` and
   * `availability`. Ignored by the native provider.
   */
  countryCode?: string;
  /**
   * IANA time zone of the location, used by REST to split days. Defaults to the device's zone.
   * Ignored by the native provider, which uses the location's own zone.
   */
  timezone?: string;
};

export type WeatherQueryResult = {
  current?: CurrentWeather;
  hourly?: HourWeather[];
  daily?: DayWeather[];
  /** `null` when the region has no minute forecast */
  minute?: MinuteWeather[] | null;
  /** Empty when there are no alerts or the region doesn't support them, see `availability` */
  alerts?: WeatherAlert[];
  availability?: WeatherAvailability;
};

type MaybePromise<T> = T | Promise<T>;

export type WeatherRestConfig = {
  /**
   * URL of your proxy (see `expo-weather-kit/server`). Required on web, because Apple's API rejects
   * CORS preflight requests. Defaults to Apple's API, which needs `token`.
   */
  baseUrl?: string;
  /**
   * WeatherKit developer token (JWT), or a function that returns one. The function runs before
   * every request, so cache the token inside it. Never ship the `.p8` key in the app.
   */
  token?: string | (() => MaybePromise<string>);
  /** Extra headers, e.g. your own auth for the proxy. */
  headers?:
    Record<string, string> | (() => MaybePromise<Record<string, string>>);
  /** BCP 47 tag for alerts and attribution. Defaults to the device language. */
  language?: string;
  /** Default for `WeatherOptions.timezone`. */
  timezone?: string;
  /** Default for `WeatherOptions.countryCode`. */
  countryCode?: string;
  /** Defaults to 15000. */
  timeoutMs?: number;
  /** Custom fetch implementation. */
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
};

export type WeatherProvider = "native" | "rest";

export type WeatherKitConfig = {
  /**
   * `auto` (default) uses the native framework when it is in the build and REST otherwise:
   * Android, web and Expo Go.
   */
  provider?: "auto" | WeatherProvider;
  rest?: WeatherRestConfig;
};
