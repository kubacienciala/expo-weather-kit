import type {
  CompassDirection,
  CurrentWeather,
  DayPartWeather,
  DayWeather,
  HourWeather,
  MinuteWeather,
  UVIndexCategory,
  WeatherAlert,
  WeatherAvailability,
} from './ExpoWeatherKit.types';
import type {
  RestAlert,
  RestCurrentWeather,
  RestDay,
  RestDayPart,
  RestHour,
  RestNextHour,
} from './rest.types';

// REST always reports metric units. The native module converts to the same ones.
const CELSIUS = '°C';
const KMH = 'km/h';
const MBAR = 'mbar';
const METERS = 'm';
const MM = 'mm';
const MM_PER_HOUR = 'mm/h';

const COMPASS: CompassDirection[] = [
  'north',
  'northNortheast',
  'northeast',
  'eastNortheast',
  'east',
  'eastSoutheast',
  'southeast',
  'southSoutheast',
  'south',
  'southSouthwest',
  'southwest',
  'westSouthwest',
  'west',
  'westNorthwest',
  'northwest',
  'northNorthwest',
];

/** SF Symbols for each condition: one name, or `[day, night]`. */
const SYMBOLS: Record<string, string | [string, string]> = {
  blizzard: 'wind.snow',
  blowingDust: 'sun.dust',
  blowingSnow: 'wind.snow',
  breezy: 'wind',
  clear: ['sun.max', 'moon.stars'],
  cloudy: 'cloud',
  drizzle: 'cloud.drizzle',
  flurries: 'cloud.snow',
  foggy: 'cloud.fog',
  freezingDrizzle: 'cloud.sleet',
  freezingRain: 'cloud.sleet',
  frigid: 'thermometer.snowflake',
  hail: 'cloud.hail',
  haze: ['sun.haze', 'moon.haze'],
  heavyRain: 'cloud.heavyrain',
  heavySnow: 'cloud.snow',
  hot: 'thermometer.sun',
  hurricane: 'hurricane',
  isolatedThunderstorms: ['cloud.sun.bolt', 'cloud.moon.bolt'],
  mostlyClear: ['sun.max', 'moon.stars'],
  mostlyCloudy: ['cloud.sun', 'cloud.moon'],
  partlyCloudy: ['cloud.sun', 'cloud.moon'],
  rain: 'cloud.rain',
  scatteredThunderstorms: ['cloud.sun.bolt', 'cloud.moon.bolt'],
  sleet: 'cloud.sleet',
  smoky: 'smoke',
  snow: 'cloud.snow',
  strongStorms: 'cloud.bolt.rain',
  sunFlurries: 'sun.snow',
  sunShowers: ['cloud.sun.rain', 'cloud.moon.rain'],
  thunderstorms: 'cloud.bolt.rain',
  tropicalStorm: 'tropicalstorm',
  windy: 'wind',
  wintryMix: 'cloud.sleet',
};

/** `MostlyClear` → `mostlyClear`, the same codes the native framework uses. */
const toCode = (value: string) => value.charAt(0).toLowerCase() + value.slice(1);

/** `mostlyClear` → `Mostly Clear` */
const toWords = (code: string) =>
  code.charAt(0).toUpperCase() + code.slice(1).replace(/([a-z])([A-Z])/g, '$1 $2');

const toSeconds = (iso: string) => Date.parse(iso) / 1000;

const toOptionalSeconds = (iso: string | undefined) => (iso ? toSeconds(iso) : undefined);

const toPrecipitation = (type: string) => (type === 'clear' ? 'none' : type);

/** Drops absent keys, so results look the same as native ones. */
function compact<T extends object>(object: T): T {
  return Object.fromEntries(
    Object.entries(object).filter(([, value]) => value !== undefined && value !== null)
  ) as T;
}

export function symbolFor(condition: string, isDaylight = true): string {
  const symbol = SYMBOLS[condition] ?? 'cloud';
  return typeof symbol === 'string' ? symbol : symbol[isDaylight ? 0 : 1];
}

export function uvCategory(index: number): UVIndexCategory {
  if (index <= 2) return 'low';
  if (index <= 5) return 'moderate';
  if (index <= 7) return 'high';
  if (index <= 10) return 'veryHigh';
  return 'extreme';
}

export function compassDirection(degrees: number): CompassDirection {
  const index = Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;
  return COMPASS[index]!;
}

function normalizeConditions(data: RestCurrentWeather | RestHour) {
  const condition = toCode(data.conditionCode);
  const hasGust = data.windGust != null;
  const hasDewPoint = data.temperatureDewPoint != null;
  return {
    temperature: data.temperature,
    temperatureUnit: CELSIUS,
    apparentTemperature: data.temperatureApparent,
    apparentTemperatureUnit: CELSIUS,
    dewPoint: data.temperatureDewPoint,
    dewPointUnit: hasDewPoint ? CELSIUS : undefined,
    condition,
    conditionDescription: toWords(condition),
    symbolName: symbolFor(condition, data.daylight),
    humidity: data.humidity,
    cloudCover: data.cloudCover,
    isDaylight: data.daylight,
    pressure: data.pressure,
    pressureUnit: MBAR,
    pressureTrend: data.pressureTrend,
    visibility: data.visibility,
    visibilityUnit: METERS,
    uvIndex: data.uvIndex,
    uvIndexCategory: uvCategory(data.uvIndex),
    windSpeed: data.windSpeed,
    windSpeedUnit: KMH,
    windDirection: data.windDirection,
    windCompassDirection:
      data.windDirection == null ? undefined : compassDirection(data.windDirection),
    windGust: data.windGust,
    windGustUnit: hasGust ? KMH : undefined,
  };
}

export function normalizeCurrent(data: RestCurrentWeather): CurrentWeather {
  return compact({
    ...normalizeConditions(data),
    date: data.asOf,
    precipitationIntensity: data.precipitationIntensity,
    precipitationIntensityUnit: MM_PER_HOUR,
  });
}

export function normalizeHour(data: RestHour): HourWeather {
  return compact({
    ...normalizeConditions(data),
    date: toSeconds(data.forecastStart),
    precipitation: toPrecipitation(data.precipitationType),
    precipitationChance: data.precipitationChance,
    precipitationAmount: data.precipitationAmount,
    precipitationAmountUnit: data.precipitationAmount == null ? undefined : MM,
  });
}

function normalizeDayPart(data: RestDayPart): DayPartWeather {
  const condition = toCode(data.conditionCode);
  return compact({
    condition,
    conditionDescription: toWords(condition),
    cloudCover: data.cloudCover,
    precipitation: toPrecipitation(data.precipitationType),
    precipitationChance: data.precipitationChance,
    precipitationAmount: data.precipitationAmount,
    precipitationAmountUnit: MM,
    snowfallAmount: data.snowfallAmount,
    snowfallAmountUnit: MM,
    windSpeed: data.windSpeed,
    windSpeedUnit: KMH,
    windDirection: data.windDirection,
  });
}

export function normalizeDay(data: RestDay): DayWeather {
  const condition = toCode(data.conditionCode);
  return compact({
    date: toSeconds(data.forecastStart),
    high: data.temperatureMax,
    highUnit: CELSIUS,
    low: data.temperatureMin,
    lowUnit: CELSIUS,
    condition,
    conditionDescription: toWords(condition),
    symbolName: symbolFor(condition),
    precipitation: toPrecipitation(data.precipitationType),
    precipitationChance: data.precipitationChance,
    precipitationAmount: data.precipitationAmount,
    precipitationAmountUnit: MM,
    snowfallAmount: data.snowfallAmount,
    snowfallAmountUnit: MM,
    uvIndex: data.maxUvIndex,
    uvIndexCategory: uvCategory(data.maxUvIndex),
    sunrise: toOptionalSeconds(data.sunrise),
    sunset: toOptionalSeconds(data.sunset),
    solarNoon: toOptionalSeconds(data.solarNoon),
    solarMidnight: toOptionalSeconds(data.solarMidnight),
    civilDawn: toOptionalSeconds(data.sunriseCivil),
    civilDusk: toOptionalSeconds(data.sunsetCivil),
    nauticalDawn: toOptionalSeconds(data.sunriseNautical),
    nauticalDusk: toOptionalSeconds(data.sunsetNautical),
    astronomicalDawn: toOptionalSeconds(data.sunriseAstronomical),
    astronomicalDusk: toOptionalSeconds(data.sunsetAstronomical),
    moonPhase: data.moonPhase === 'thirdQuarter' ? 'lastQuarter' : data.moonPhase,
    moonrise: toOptionalSeconds(data.moonrise),
    moonset: toOptionalSeconds(data.moonset),
    daytimeForecast: data.daytimeForecast && normalizeDayPart(data.daytimeForecast),
    overnightForecast: data.overnightForecast && normalizeDayPart(data.overnightForecast),
  });
}

export function normalizeMinutes(data: RestNextHour): MinuteWeather[] {
  const periods = (data.summary ?? []).map((period) => ({
    condition: period.condition,
    start: toSeconds(period.startTime),
    end: period.endTime ? toSeconds(period.endTime) : Infinity,
  }));
  return data.minutes.map((minute) => {
    const date = toSeconds(minute.startTime);
    // REST gives the precipitation type per period, not per minute.
    const period = periods.find(({ start, end }) => date >= start && date < end);
    const type = period ? toPrecipitation(period.condition) : 'none';
    // A period can be `clear` although some of its minutes have a chance of precipitation.
    const precipitation =
      type === 'none' && minute.precipitationIntensity > 0 ? 'precipitation' : type;
    return {
      date,
      precipitation,
      precipitationDescription: toWords(precipitation),
      precipitationChance: minute.precipitationChance,
      precipitationIntensity: minute.precipitationIntensity,
      precipitationIntensityUnit: MM_PER_HOUR,
    };
  });
}

export function normalizeAlert(data: RestAlert, collectionUrl = ''): WeatherAlert {
  return compact({
    summary: data.description,
    severity: data.severity,
    source: data.source,
    detailsURL: data.detailsUrl ?? collectionUrl,
    region: data.areaName,
  });
}

export function normalizeAvailability(dataSets: string[]): WeatherAvailability {
  const kind = (name: string) => (dataSets.includes(name) ? 'available' : 'unsupported');
  return {
    alertAvailability: kind('weatherAlerts'),
    minuteAvailability: kind('forecastNextHour'),
  };
}
