import type {
  WeatherAttribution,
  WeatherOptions,
  WeatherQueryResult,
  WeatherRestConfig,
} from './ExpoWeatherKit.types';
import { WeatherKitError } from './WeatherKitError';
import {
  normalizeAlert,
  normalizeAvailability,
  normalizeCurrent,
  normalizeDay,
  normalizeHour,
  normalizeMinutes,
} from './normalize';
import type { RestAttribution, RestWeather } from './rest.types';

const APPLE_ORIGIN = 'https://weatherkit.apple.com';
const APPLE_API = `${APPLE_ORIGIN}/api/v1`;
const LEGAL_PAGE = 'https://developer.apple.com/weatherkit/data-source-attribution/';
const DEFAULT_TIMEOUT = 15_000;

const toIso = (seconds: number) => new Date(seconds * 1000).toISOString().replace(/\.\d+Z$/, 'Z');

const currentHour = () => Math.floor(Date.now() / 3_600_000) * 3600;

/** About 11 m. Avoids exponent notation in the URL and lets nearby requests share a cache. */
const toCoordinate = (value: number) => Number(value.toFixed(4));

function deviceSetting(key: 'locale' | 'timeZone', fallback: string): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions()[key] || fallback;
  } catch {
    return fallback;
  }
}

function errorForStatus(status: number, reason: string): WeatherKitError {
  const suffix = reason ? `: ${reason}` : '';
  if (status === 401 || status === 403) {
    return new WeatherKitError(
      'ERR_WEATHER_UNAUTHORIZED',
      `WeatherKit rejected the request (${status})${suffix}. Check the developer token.`,
      { status }
    );
  }
  if (status === 429) {
    return new WeatherKitError(
      'ERR_WEATHER_RATE_LIMITED',
      `WeatherKit request limit exceeded (429)${suffix}`,
      { status }
    );
  }
  return new WeatherKitError(
    'ERR_WEATHER_REQUEST_FAILED',
    `WeatherKit request failed (${status})${suffix}`,
    { status }
  );
}

/** WeatherKit REST API client that returns the same data shapes as the native module. */
export class WeatherKitRestClient {
  constructor(
    private readonly config: WeatherRestConfig,
    private readonly isWeb: boolean
  ) {}

  async query(options: WeatherOptions): Promise<WeatherQueryResult> {
    const { hourlyRange, dailyRange } = options;
    const hourly = options.hourly || !!hourlyRange;
    const daily = options.daily || !!dailyRange;
    const countryCode = options.countryCode ?? this.config.countryCode;

    if ((options.alerts || options.availability) && !countryCode) {
      throw new WeatherKitError(
        'ERR_WEATHER_INVALID_ARGUMENT',
        'The WeatherKit REST API needs `countryCode` for `alerts` and `availability`.'
      );
    }

    const dataSets = [
      options.current && 'currentWeather',
      hourly && 'forecastHourly',
      daily && 'forecastDaily',
      options.minute && 'forecastNextHour',
      options.alerts && 'weatherAlerts',
    ].filter((name): name is string => !!name);

    const position = `${toCoordinate(options.latitude)}/${toCoordinate(options.longitude)}`;
    const [weather, available] = await Promise.all([
      dataSets.length
        ? this.request<RestWeather>(`weather/${encodeURIComponent(this.language)}/${position}`, {
            dataSets: dataSets.join(','),
            timezone: options.timezone ?? this.config.timezone ?? deviceSetting('timeZone', 'UTC'),
            countryCode,
            // Next to a daily forecast, Apple starts the hours in the past unless told otherwise.
            hourlyStart: hourly ? toIso(hourlyRange?.start ?? currentHour()) : undefined,
            hourlyEnd: hourlyRange && toIso(hourlyRange.end),
            dailyStart: dailyRange && toIso(dailyRange.start),
            dailyEnd: dailyRange && toIso(dailyRange.end),
          })
        : undefined,
      options.availability
        ? this.request<string[]>(`availability/${position}`, {
            country: countryCode,
          })
        : undefined,
    ]);

    try {
      return this.normalize(weather, available, { ...options, hourly, daily });
    } catch (cause) {
      if (cause instanceof WeatherKitError) throw cause;
      throw new WeatherKitError(
        'ERR_WEATHER_INVALID_RESPONSE',
        'The weather service returned data in an unexpected format.',
        { cause }
      );
    }
  }

  async attribution(): Promise<WeatherAttribution> {
    // Public endpoint: no token needed and CORS is allowed, so the proxy isn't involved.
    const load = (language: string) =>
      this.fetchJson<RestAttribution>(
        `${APPLE_ORIGIN}/attribution/${encodeURIComponent(language)}`,
        {}
      );
    let data: RestAttribution;
    try {
      data = await load(this.language);
    } catch (error) {
      // An unsupported language shouldn't hide the legally required mark.
      if (!(error instanceof WeatherKitError) || error.status === undefined) throw error;
      data = await load('en');
    }
    const url = (path: string | undefined) => (path ? new URL(path, APPLE_ORIGIN).href : undefined);
    return {
      serviceName: data.serviceName ?? 'Apple Weather',
      legalPageURL: LEGAL_PAGE,
      legalAttributionText: '',
      combinedMarkDarkURL: url(data['logoDark@3x']),
      combinedMarkLightURL: url(data['logoLight@3x']),
      squareMarkURL: url(data['logoSquare@3x']),
    };
  }

  private get language(): string {
    return this.config.language ?? deviceSetting('locale', 'en');
  }

  private normalize(
    weather: RestWeather | undefined,
    available: string[] | undefined,
    options: WeatherOptions
  ): WeatherQueryResult {
    const result: WeatherQueryResult = {};
    if (options.current && weather?.currentWeather) {
      result.current = normalizeCurrent(weather.currentWeather);
    }
    if (options.hourly && weather?.forecastHourly) {
      result.hourly = weather.forecastHourly.hours.map(normalizeHour);
    }
    if (options.daily && weather?.forecastDaily) {
      result.daily = weather.forecastDaily.days.map(normalizeDay);
    }
    if (options.minute) {
      // Unsupported regions get no data set or an empty one.
      const nextHour = weather?.forecastNextHour;
      result.minute = nextHour?.minutes.length ? normalizeMinutes(nextHour) : null;
    }
    if (options.alerts) {
      const alerts = weather?.weatherAlerts;
      result.alerts = (alerts?.alerts ?? []).map((alert) =>
        normalizeAlert(alert, alerts?.detailsUrl)
      );
    }
    if (available) {
      result.availability = normalizeAvailability(available);
    }
    return result;
  }

  private async request<T>(path: string, query: Record<string, string | undefined>): Promise<T> {
    const { baseUrl, token, headers } = this.config;
    if (!baseUrl && this.isWeb) {
      throw new WeatherKitError(
        'ERR_WEATHER_NOT_CONFIGURED',
        "Browsers can't call Apple's WeatherKit REST API directly (no CORS). Set `rest.baseUrl` to your proxy, see `expo-weather-kit/server`."
      );
    }
    if (!baseUrl && !token) {
      throw new WeatherKitError(
        'ERR_WEATHER_NOT_CONFIGURED',
        'WeatherKit REST is not configured. Call `configure({ rest: { baseUrl } })` or `configure({ rest: { token } })` first.'
      );
    }

    const requestHeaders = {
      ...(typeof headers === 'function' ? await headers() : headers),
    };
    const jwt = typeof token === 'function' ? await token() : token;
    if (jwt) requestHeaders.Authorization = `Bearer ${jwt}`;

    const search = Object.entries(query)
      .filter((entry): entry is [string, string] => !!entry[1])
      .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
      .join('&');
    const base = (baseUrl ?? APPLE_API).replace(/\/+$/, '');
    return this.fetchJson<T>(`${base}/${path}?${search}`, requestHeaders);
  }

  private async fetchJson<T>(url: string, headers: Record<string, string>): Promise<T> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, this.config.timeoutMs ?? DEFAULT_TIMEOUT);

    try {
      const doFetch = this.config.fetch ?? fetch;
      const response = await doFetch(url, {
        headers,
        signal: controller.signal,
      });
      const body = await response.text();
      if (!response.ok) {
        throw errorForStatus(response.status, readReason(body));
      }
      try {
        return JSON.parse(body) as T;
      } catch (cause) {
        throw new WeatherKitError(
          'ERR_WEATHER_INVALID_RESPONSE',
          'The weather service did not return JSON. Check `rest.baseUrl`.',
          { status: response.status, cause }
        );
      }
    } catch (cause) {
      if (cause instanceof WeatherKitError) throw cause;
      throw timedOut
        ? new WeatherKitError('ERR_WEATHER_TIMEOUT', 'The weather request timed out.', { cause })
        : new WeatherKitError('ERR_WEATHER_NETWORK', 'Could not reach the weather service.', {
            cause,
          });
    } finally {
      clearTimeout(timer);
    }
  }
}

function readReason(body: string): string {
  try {
    const { reason } = JSON.parse(body) as { reason?: unknown };
    return typeof reason === 'string' ? reason : '';
  } catch {
    return '';
  }
}
