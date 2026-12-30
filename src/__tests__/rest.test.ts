import type { WeatherRestConfig } from '../ExpoWeatherKit.types';
import { WeatherKitError } from '../WeatherKitError';
import { WeatherKitRestClient } from '../WeatherKitRestClient';

const NOW = '2026-12-30T09:00:00Z';
const NOW_SECONDS = Date.parse(NOW) / 1000;

const conditions = {
  cloudCover: 0.4,
  conditionCode: 'MostlyClear',
  daylight: false,
  humidity: 0.8,
  pressure: 1013.2,
  pressureTrend: 'rising',
  temperature: -2.5,
  temperatureApparent: -7,
  temperatureDewPoint: -4,
  uvIndex: 8,
  visibility: 20000,
  windDirection: 350,
  windGust: 30,
  windSpeed: 12,
};

const dayPart = {
  cloudCover: 0.5,
  conditionCode: 'Snow',
  precipitationAmount: 3,
  precipitationChance: 0.7,
  precipitationType: 'snow',
  snowfallAmount: 30,
  windSpeed: 9,
};

const weather = {
  currentWeather: { ...conditions, asOf: NOW, precipitationIntensity: 0.3 },
  forecastHourly: {
    hours: [
      {
        ...conditions,
        forecastStart: NOW,
        precipitationAmount: 0,
        precipitationChance: 0,
        precipitationType: 'clear',
      },
    ],
  },
  forecastDaily: {
    days: [
      {
        ...dayPart,
        forecastStart: NOW,
        maxUvIndex: 1,
        moonPhase: 'thirdQuarter',
        sunrise: NOW,
        sunriseCivil: NOW,
        temperatureMax: 1,
        temperatureMin: -6,
        daytimeForecast: dayPart,
      },
    ],
  },
  forecastNextHour: {
    summary: [
      { condition: 'clear', startTime: NOW, endTime: '2026-12-30T09:01:00Z' },
      { condition: 'snow', startTime: '2026-12-30T09:01:00Z' },
    ],
    minutes: [
      { startTime: NOW, precipitationChance: 0, precipitationIntensity: 0 },
      {
        startTime: '2026-12-30T09:01:00Z',
        precipitationChance: 0.9,
        precipitationIntensity: 1.5,
      },
    ],
  },
  weatherAlerts: {
    detailsUrl: 'https://example.com/all',
    alerts: [
      {
        areaName: 'Małopolska',
        description: 'Frost',
        severity: 'severe',
        source: 'IMGW',
      },
    ],
  },
};

const krakow = { latitude: 50.06, longitude: 19.94 };

function setup(
  respond: (url: string, init: RequestInit) => Response | Promise<Response>,
  config: WeatherRestConfig = {},
  isWeb = false
) {
  const fetchMock = jest.fn(async (url: string, init: RequestInit) => respond(url, init));
  const client = new WeatherKitRestClient(
    {
      baseUrl: 'https://proxy.test/api/',
      language: 'pl',
      timezone: 'Europe/Warsaw',
      fetch: fetchMock,
      ...config,
    },
    isWeb
  );
  return { client, fetchMock };
}

// The web test environment has no `Response`.
const text = (body: string, status = 200) =>
  ({ ok: status < 400, status, text: async () => body }) as Response;
const json = (body: unknown, status = 200) => text(JSON.stringify(body), status);

const errorOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => undefined,
    (reason) => reason
  );
  expect(error).toBeInstanceOf(WeatherKitError);
  return error as WeatherKitError;
};

describe('query', () => {
  beforeEach(() => jest.spyOn(Date, 'now').mockReturnValue((NOW_SECONDS + 1234) * 1000));
  afterEach(() => jest.restoreAllMocks());

  it('requests all data sets at once and normalizes them', async () => {
    const { client, fetchMock } = setup((url) =>
      json(url.includes('/availability/') ? ['weatherAlerts', 'currentWeather'] : weather)
    );
    const result = await client.query({
      ...krakow,
      current: true,
      hourly: true,
      daily: true,
      minute: true,
      alerts: true,
      availability: true,
      countryCode: 'PL',
    });

    const urls = fetchMock.mock.calls.map(([url]) => new URL(url));
    expect(urls).toHaveLength(2);
    expect(urls[0]!.pathname).toBe('/api/weather/pl/50.06/19.94');
    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({
      dataSets: 'currentWeather,forecastHourly,forecastDaily,forecastNextHour,weatherAlerts',
      timezone: 'Europe/Warsaw',
      countryCode: 'PL',
      hourlyStart: NOW,
    });
    expect(urls[1]!.href).toBe('https://proxy.test/api/availability/50.06/19.94?country=PL');

    expect(result.current).toMatchObject({
      date: NOW,
      condition: 'mostlyClear',
      conditionDescription: 'Mostly Clear',
      symbolName: 'moon.stars',
      temperature: -2.5,
      temperatureUnit: '°C',
      uvIndexCategory: 'veryHigh',
      windCompassDirection: 'north',
      windGustUnit: 'km/h',
      precipitationIntensity: 0.3,
    });
    expect(result.hourly![0]).toMatchObject({
      date: NOW_SECONDS,
      precipitation: 'none',
    });
    expect(result.daily![0]).toMatchObject({
      date: NOW_SECONDS,
      high: 1,
      low: -6,
      moonPhase: 'lastQuarter',
      sunrise: NOW_SECONDS,
      civilDawn: NOW_SECONDS,
      snowfallAmount: 30,
      daytimeForecast: { condition: 'snow', precipitation: 'snow' },
    });
    expect(result.daily![0]).not.toHaveProperty('sunset');
    expect(result.daily![0]).not.toHaveProperty('overnightForecast');
    expect(result.minute!.map((minute) => minute.precipitation)).toEqual(['none', 'snow']);
    expect(result.alerts).toEqual([
      {
        summary: 'Frost',
        severity: 'severe',
        source: 'IMGW',
        detailsURL: 'https://example.com/all',
        region: 'Małopolska',
      },
    ]);
    expect(result.availability).toEqual({
      alertAvailability: 'available',
      minuteAvailability: 'unsupported',
    });
  });

  it('sends ranges as ISO dates and a range implies its data set', async () => {
    const { client, fetchMock } = setup(() => json(weather));
    const result = await client.query({
      ...krakow,
      hourlyRange: { start: NOW_SECONDS + 0.7, end: NOW_SECONDS + 3600 },
    });
    const { searchParams } = new URL(fetchMock.mock.calls[0]![0]);
    expect(searchParams.get('dataSets')).toBe('forecastHourly');
    expect(searchParams.get('hourlyStart')).toBe('2026-12-30T09:00:00Z');
    expect(searchParams.get('hourlyEnd')).toBe('2026-12-30T10:00:00Z');
    expect(Object.keys(result)).toEqual(['hourly']);
  });

  it('returns null minutes and no alerts where they are unsupported', async () => {
    for (const body of [{}, { forecastNextHour: { minutes: [], summary: [] } }]) {
      const { client } = setup(() => json(body));
      expect(
        await client.query({ ...krakow, minute: true, alerts: true, countryCode: 'PL' })
      ).toEqual({ minute: null, alerts: [] });
    }
  });

  it('does not call a minute dry when it has precipitation', async () => {
    const minutes = [{ startTime: NOW, precipitationChance: 0.43, precipitationIntensity: 0.71 }];
    const summary = [{ condition: 'clear', startTime: NOW }];
    const { client } = setup(() => json({ forecastNextHour: { minutes, summary } }));
    const { minute } = await client.query({ ...krakow, minute: true });
    expect(minute![0]!.precipitation).toBe('precipitation');
  });

  it('never puts exponents in the URL', async () => {
    const { client, fetchMock } = setup(() => json(weather));
    await client.query({ latitude: 1e-7, longitude: -0.00012, current: true });
    expect(new URL(fetchMock.mock.calls[0]![0]).pathname).toBe('/api/weather/pl/0/-0.0001');
  });

  it('requires a country for alerts instead of silently returning none', async () => {
    const { client, fetchMock } = setup(() => json(weather));
    const error = await errorOf(client.query({ ...krakow, alerts: true }));
    expect(error.code).toBe('ERR_WEATHER_INVALID_ARGUMENT');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('authentication', () => {
  it('calls Apple with a token from an async function', async () => {
    const { client, fetchMock } = setup(() => json(weather), {
      baseUrl: undefined,
      token: async () => 'jwt',
      headers: { 'X-Extra': '1' },
    });
    await client.query({ ...krakow, current: true });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toMatch(/^https:\/\/weatherkit\.apple\.com\/api\/v1\/weather\/pl\//);
    expect(init.headers).toEqual({
      Authorization: 'Bearer jwt',
      'X-Extra': '1',
    });
  });

  it('explains missing configuration', async () => {
    const missing = setup(() => json(weather), { baseUrl: undefined });
    const web = setup(() => json(weather), { baseUrl: undefined, token: 'jwt' }, true);
    for (const { client, fetchMock } of [missing, web]) {
      const error = await errorOf(client.query({ ...krakow, current: true }));
      expect(error.code).toBe('ERR_WEATHER_NOT_CONFIGURED');
      expect(fetchMock).not.toHaveBeenCalled();
    }
  });
});

describe('errors', () => {
  it.each([
    [401, 'ERR_WEATHER_UNAUTHORIZED'],
    [429, 'ERR_WEATHER_RATE_LIMITED'],
    [500, 'ERR_WEATHER_REQUEST_FAILED'],
  ])('maps status %i to %s', async (status, code) => {
    const { client } = setup(() => json({ reason: 'NOPE' }, status));
    const error = await errorOf(client.query({ ...krakow, current: true }));
    expect(error).toMatchObject({ code, status });
    expect(error.message).toContain('NOPE');
  });

  it('reports non-JSON and malformed answers', async () => {
    for (const body of ['<html>', '{"forecastDaily":{}}']) {
      const { client } = setup(() => text(body));
      const error = await errorOf(client.query({ ...krakow, daily: true }));
      expect(error.code).toBe('ERR_WEATHER_INVALID_RESPONSE');
    }
  });

  it('tells a timeout from a network failure', async () => {
    const offline = setup(() => Promise.reject(new TypeError('Failed to fetch')));
    expect((await errorOf(offline.client.query({ ...krakow, current: true }))).code).toBe(
      'ERR_WEATHER_NETWORK'
    );
    const slow = setup(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal!.addEventListener('abort', () => reject(new Error('Aborted')));
        }),
      { timeoutMs: 10 }
    );
    expect((await errorOf(slow.client.query({ ...krakow, current: true }))).code).toBe(
      'ERR_WEATHER_TIMEOUT'
    );
  });
});

describe('attribution', () => {
  const logos = {
    serviceName: 'Apple Weather',
    'logoDark@3x': '/assets/dark.png',
  };

  it('works without any configuration', async () => {
    const { client } = setup(() => json(logos), { baseUrl: undefined }, true);
    expect(await client.attribution()).toMatchObject({
      serviceName: 'Apple Weather',
      combinedMarkDarkURL: 'https://weatherkit.apple.com/assets/dark.png',
      legalPageURL: expect.stringMatching(/^https:/),
    });
  });

  it('falls back to English when the language is rejected', async () => {
    const { client, fetchMock } = setup((url) =>
      url.endsWith('/en') ? json(logos) : json({}, 404)
    );
    await client.attribution();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
