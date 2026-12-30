// Made-up answers in the format of the WeatherKit REST API, for `npm run proxy:demo`.

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (time) => new Date(time).toISOString().replace(/\.\d+Z$/, 'Z');

// Matched by longitude, see cities.ts. `utc` is the winter offset.
const SCENES = [
  { longitude: 19.94, utc: 1, hour: 11, now: 'Snow', later: 'MostlyCloudy', high: 1, low: -6, type: 'snow', chance: 0.7,
    alert: { description: 'Heavy snow expected this evening', severity: 'moderate', source: 'Sample data', areaName: 'Kraków' } },
  { longitude: -122.42, utc: -8, hour: 14, now: 'MostlyClear', later: 'Clear', high: 17, low: 9, type: 'clear', chance: 0 },
  { longitude: 139.69, utc: 9, hour: 20, now: 'Clear', later: 'PartlyCloudy', high: 12, low: 3, type: 'clear', chance: 0 },
  { longitude: -0.13, utc: 0, hour: 15, now: 'Rain', later: 'Drizzle', high: 11, low: 6, type: 'rain', chance: 0.8 },
];
const WEEK = ['PartlyCloudy', 'MostlyClear', 'Cloudy', 'Drizzle', 'Rain', 'Windy', 'MostlyCloudy', 'Clear', 'Clear'];

export function sampleWeather(url) {
  const { pathname, searchParams } = new URL(url);
  if (pathname.includes('/availability/')) return ['forecastNextHour', 'weatherAlerts'];

  const longitude = Number(pathname.split('/').pop());
  const distance = (item) => Math.abs(item.longitude - longitude);
  const scene = SCENES.reduce((best, item) => (distance(item) < distance(best) ? item : best));

  // Every city gets a fixed local hour, so the demo always looks the same.
  const midnight = Math.floor(Date.now() / DAY) * DAY - scene.utc * HOUR;
  const now = midnight + scene.hour * HOUR;
  const wet = scene.chance > 0;

  const conditions = (hour, code) => {
    const daylight = hour % 24 >= 7 && hour % 24 < 17;
    const warmth = (Math.cos(((hour - 14) / 24) * 2 * Math.PI) + 1) / 2;
    const temperature = scene.low + (scene.high - scene.low) * warmth;
    return {
      cloudCover: wet ? 0.9 : 0.2,
      conditionCode: code,
      daylight,
      humidity: wet ? 0.86 : 0.58,
      pressure: wet ? 1004 : 1021,
      pressureTrend: wet ? 'falling' : 'steady',
      temperature,
      temperatureApparent: temperature - (wet ? 4 : 1),
      temperatureDewPoint: temperature - (wet ? 2 : 8),
      uvIndex: daylight ? (wet ? 1 : 3) : 0,
      visibility: wet ? 6000 : 24000,
      windDirection: 245,
      windGust: wet ? 34 : 18,
      windSpeed: wet ? 19 : 9,
    };
  };

  const all = {
    currentWeather: {
      ...conditions(scene.hour, scene.now),
      asOf: iso(now),
      precipitationIntensity: wet ? 1.2 : 0,
    },
    forecastHourly: {
      hours: Array.from({ length: 48 }, (_, index) => {
        const falling = wet && index < 7;
        return {
          ...conditions(scene.hour + index, index < 7 ? scene.now : scene.later),
          forecastStart: iso(now + index * HOUR),
          precipitationAmount: falling ? 0.8 : 0,
          precipitationChance: falling ? scene.chance - index * 0.08 : 0,
          precipitationType: falling ? scene.type : 'clear',
        };
      }),
    },
    forecastDaily: {
      days: Array.from({ length: 10 }, (_, index) => {
        const code = index === 0 ? scene.now : WEEK[index - 1];
        const type = index === 0 ? scene.type : /Rain|Drizzle/.test(code) ? 'rain' : 'clear';
        const start = midnight + index * DAY;
        const shift = Math.round(3 * Math.sin(index * 1.3));
        return {
          conditionCode: code,
          forecastStart: iso(start),
          maxUvIndex: 2,
          moonPhase: 'waningGibbous',
          precipitationAmount: type === 'clear' ? 0 : 5.4,
          precipitationChance: type === 'clear' ? 0 : index === 0 ? scene.chance : 0.5,
          precipitationType: type,
          snowfallAmount: type === 'snow' ? 54 : 0,
          sunrise: iso(start + 7.4 * HOUR),
          sunset: iso(start + 16.6 * HOUR),
          temperatureMax: scene.high + shift,
          temperatureMin: scene.low + Math.round(shift / 2),
        };
      }),
    },
    forecastNextHour: {
      summary: [{ condition: scene.type, startTime: iso(now) }],
      minutes: Array.from({ length: 60 }, (_, index) => ({
        startTime: iso(now + index * 60_000),
        precipitationChance: scene.chance,
        precipitationIntensity: wet ? 1.2 + Math.sin(index / 8) + 0.25 * Math.sin(index) : 0,
      })),
    },
    weatherAlerts: { alerts: scene.alert ? [scene.alert] : [] },
  };
  const dataSets = searchParams.get('dataSets')?.split(',') ?? [];
  return Object.fromEntries(Object.entries(all).filter(([name]) => dataSets.includes(name)));
}
