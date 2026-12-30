// Subset of the WeatherKit REST API schema used by this library.
// https://developer.apple.com/documentation/weatherkitrestapi

type RestConditions = {
  cloudCover?: number;
  conditionCode: string;
  daylight?: boolean;
  humidity: number;
  pressure: number;
  pressureTrend?: string;
  temperature: number;
  temperatureApparent: number;
  temperatureDewPoint?: number;
  uvIndex: number;
  visibility: number;
  windDirection?: number;
  windGust?: number;
  windSpeed: number;
};

export type RestCurrentWeather = RestConditions & {
  asOf: string;
  precipitationIntensity: number;
};

export type RestHour = RestConditions & {
  forecastStart: string;
  precipitationAmount?: number;
  precipitationChance: number;
  precipitationType: string;
};

export type RestDayPart = {
  cloudCover: number;
  conditionCode: string;
  precipitationAmount: number;
  precipitationChance: number;
  precipitationType: string;
  snowfallAmount: number;
  windDirection?: number;
  windSpeed: number;
};

export type RestDay = {
  conditionCode: string;
  daytimeForecast?: RestDayPart;
  forecastStart: string;
  maxUvIndex: number;
  moonPhase: string;
  moonrise?: string;
  moonset?: string;
  overnightForecast?: RestDayPart;
  precipitationAmount: number;
  precipitationChance: number;
  precipitationType: string;
  snowfallAmount: number;
  solarMidnight?: string;
  solarNoon?: string;
  sunrise?: string;
  sunriseAstronomical?: string;
  sunriseCivil?: string;
  sunriseNautical?: string;
  sunset?: string;
  sunsetAstronomical?: string;
  sunsetCivil?: string;
  sunsetNautical?: string;
  temperatureMax: number;
  temperatureMin: number;
};

export type RestNextHour = {
  minutes: {
    precipitationChance: number;
    precipitationIntensity: number;
    startTime: string;
  }[];
  summary?: { condition: string; startTime: string; endTime?: string }[];
};

export type RestAlert = {
  areaName?: string;
  description: string;
  detailsUrl?: string;
  severity: string;
  source: string;
};

export type RestWeather = {
  currentWeather?: RestCurrentWeather;
  forecastDaily?: { days: RestDay[] };
  forecastHourly?: { hours: RestHour[] };
  forecastNextHour?: RestNextHour;
  weatherAlerts?: { alerts: RestAlert[]; detailsUrl?: string };
};

export type RestAttribution = {
  serviceName?: string;
  'logoDark@3x'?: string;
  'logoLight@3x'?: string;
  'logoSquare@3x'?: string;
};
