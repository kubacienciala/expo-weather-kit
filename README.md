# expo-weather-kit

[![npm](https://img.shields.io/npm/v/expo-weather-kit)](https://www.npmjs.com/package/expo-weather-kit) [![CI](https://github.com/kubacienciala/expo-weather-kit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/kubacienciala/expo-weather-kit/actions/workflows/ci.yml)

Apple WeatherKit for Expo and React Native. One typed API for current conditions, hourly, daily and minute forecasts, weather alerts and attribution, on every platform:

![Example app showing a sunny, snowy and clear night forecast, and weather details](docs/demo.webp)

<p align="center"><sub>The <a href="example">example app</a> running on web with sample data. <a href="#example">Try it</a> without an Apple account.</sub></p>

| Platform        | Data source                                    | What you need                        |
| --------------- | ---------------------------------------------- | ------------------------------------ |
| iOS, iPadOS 16+ | Native WeatherKit framework                    | WeatherKit entitlement               |
| Android         | WeatherKit REST API                            | Your proxy, or a token from a server |
| Web             | WeatherKit REST API                            | Your proxy                           |
| Expo Go         | WeatherKit REST API (no native module there)   | Same as Android                      |

The native module and the REST client return the same fields in the same metric units. tvOS 16+ should work through the native module but hasn't been tested.

WeatherKit requires an [Apple Developer Program](https://developer.apple.com/programs/) membership, on all platforms.

## Installation

```bash
npx expo install expo-weather-kit
```

## iOS setup

1. Add the config plugin, which sets the `com.apple.developer.weatherkit` entitlement:

   ```json
   {
     "expo": {
       "plugins": ["expo-weather-kit"]
     }
   }
   ```

2. In [Identifiers](https://developer.apple.com/account/resources/identifiers/list), open your App ID and enable **WeatherKit** under both **Capabilities** and **App Services**.

3. Rebuild the app: `npx expo prebuild --clean && npx expo run:ios`, or a new EAS build.

If your app doesn't use a config plugin setup, add the WeatherKit capability in Xcode. If your deployment target is below iOS 16, raise it with [`expo-build-properties`](https://docs.expo.dev/versions/latest/sdk/build-properties/).

## Android and web setup

The REST API needs a token signed with a private key. **The key must stay on a server**: anyone can extract it from an app or a web page. This package includes the server part.

### 1. Create the credentials

In your Apple Developer account:

- [Keys](https://developer.apple.com/account/resources/authkeys/list): create a key with **WeatherKit** enabled and download the `.p8` file. Note its Key ID.
- [Identifiers](https://developer.apple.com/account/resources/identifiers/list): create a **Services ID**, e.g. `com.example.weatherkit-client`. An App ID with WeatherKit enabled worked too when we tried it, but Apple only documents Services IDs.

### 2. Deploy the proxy

`createWeatherKitHandler` takes a standard `Request` and returns a `Response`, so it runs in Expo Router API routes, Next.js route handlers, Cloudflare Workers, Deno, Bun and Node 20+. With Expo Router:

```ts
// app/api/weather/[...path]+api.ts
import { createWeatherKitHandler } from 'expo-weather-kit/server';

export const GET = createWeatherKitHandler({
  teamId: process.env.APPLE_TEAM_ID!,
  serviceId: process.env.WEATHERKIT_SERVICE_ID!,
  keyId: process.env.WEATHERKIT_KEY_ID!,
  privateKey: process.env.WEATHERKIT_PRIVATE_KEY!, // contents of the .p8 file
});
```

Never give these variables the `EXPO_PUBLIC_` prefix, which would put them in the app.

| Option           | Default                | Description                                                                           |
| ---------------- | ---------------------- | ------------------------------------------------------------------------------------- |
| `allowedOrigins` | same origin only       | Origins that may call the proxy from a browser, or `'*'`. Then also route `OPTIONS` to the handler. |
| `authorize`      | allows everyone        | `(request) => boolean`. Return `false` to answer 401.                                 |
| `cacheControl`   | `public, max-age=300`  | Header for successful answers. `private, max-age=300` when `authorize` is set.        |

> CORS only restricts browsers. Requests through a public proxy count towards your WeatherKit quota, so protect it with `authorize` or your host's rate limiting.

### 3. Configure the app

Once, before the first request:

```ts
import { configure } from 'expo-weather-kit';

configure({
  rest: {
    baseUrl: 'https://example.com/api/weather',
    countryCode: 'US', // needed for alerts and availability
  },
});
```

iOS builds keep using the native framework and ignore `rest`.

### Without a proxy (Android only)

Android can call Apple directly with a short-lived token from your server. Create it there with `createWeatherKitToken` from `expo-weather-kit/server`:

```ts
configure({
  rest: { token: () => getCachedTokenFromMyServer() }, // runs before every request
});
```

This can't work on web: Apple's API rejects the CORS preflight request that browsers send.

## Usage

```ts
import { getCurrentWeather, getWeatherQuery } from 'expo-weather-kit';

const current = await getCurrentWeather(37.779, -122.419);
console.log(current.temperature, current.conditionDescription);

const now = Date.now() / 1000;
const { hourly, daily, minute, alerts } = await getWeatherQuery({
  latitude: 37.779,
  longitude: -122.419,
  hourlyRange: { start: now, end: now + 12 * 3600 },
  daily: true,
  minute: true,
  alerts: true,
  countryCode: 'US',
  timezone: 'America/Los_Angeles',
});
```

The functions are also available on the default export: `ExpoWeatherKit.getCurrentWeather(…)`.

### `getWeatherQuery(options)`

| Option                       | Description                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------- |
| `latitude`, `longitude`      | Required.                                                                                         |
| `current`, `hourly`, `daily` | Data sets to fetch.                                                                               |
| `minute`                     | Precipitation for the next hour. `null` where Apple doesn't offer it.                             |
| `alerts`                     | Severe weather alerts.                                                                            |
| `availability`               | Whether alerts and minute forecasts are supported at the location.                                |
| `hourlyRange`, `dailyRange`  | `{ start, end }` as Unix timestamps in **seconds**. Fetches the data set even without its flag.   |
| `countryCode`                | REST only. ISO code of the location's country. Required for `alerts` and `availability`.          |
| `timezone`                   | REST only. IANA zone of the location, used to split days. Defaults to the device's zone.          |

Only the requested data sets are fetched and returned. Apple limits ranges: each request returns up to 10 days, forecasts reach 10 days ahead, and history starts on August 1, 2021.

Without `hourlyRange`, hours start with the current one, but how many you get varies. REST returns about a day, or about 10 days together with `daily`. Set the range when the length matters.

An empty `alerts` array means there are no alerts _or_ the region doesn't support them. Check `availability` to tell which.

### Data

All values are metric: `°C`, `km/h`, `mbar`, `m`, `mm` and `mm/h`. Units are also included, e.g. `temperatureUnit`. Fractions such as `humidity` and `precipitationChance` are 0–1. Dates are Unix timestamps in seconds, except `current.date`, which is an ISO 8601 string. See [the types](src/ExpoWeatherKit.types.ts) for all fields.

Use `condition` (`mostlyCloudy`) for logic and `conditionDescription` (`Mostly Cloudy`) for display.

Differences between the data sources:

| Field                                   | Native                                | REST                                      |
| --------------------------------------- | ------------------------------------- | ----------------------------------------- |
| `conditionDescription`                  | Localized                             | English                                   |
| `symbolName` (SF Symbols)               | From Apple                            | Derived from the condition                |
| `daytimeForecast`, `overnightForecast`  | iOS 18+                               | Yes                                       |
| Precipitation type `precipitation`      | Never                                 | When Apple doesn't specify the type       |
| Day boundaries                          | Location's time zone                  | `timezone`                                |
| `legalAttributionText`                  | iOS 16.4+                             | Empty, link to `legalPageURL`             |

### `getWeatherAttribution()`

Apple [requires](https://developer.apple.com/weatherkit/#attribution-requirements) apps that show WeatherKit data to display the Apple Weather mark and a link to the legal page. This works on every platform without any configuration.

```tsx
const attribution = await getWeatherAttribution();

<Pressable onPress={() => Linking.openURL(attribution.legalPageURL)}>
  <Image
    source={{ uri: isDark ? attribution.combinedMarkDarkURL : attribution.combinedMarkLightURL }}
    accessibilityLabel={attribution.serviceName}
    resizeMode="contain"
    style={{ width: 100, height: 20 }}
  />
</Pressable>;
```

### `configure(config)`

| Option             | Default             | Description                                                        |
| ------------------ | ------------------- | ------------------------------------------------------------------ |
| `provider`         | `'auto'`            | `'native'` or `'rest'` to force one. `auto` prefers native.        |
| `rest.baseUrl`     | Apple's API         | URL of your proxy.                                                 |
| `rest.token`       | –                   | Token, or a function that returns one.                             |
| `rest.headers`     | –                   | Extra headers, or a function that returns them.                    |
| `rest.language`    | Device language     | Language of alerts and the attribution mark.                       |
| `rest.timezone`    | Device time zone    | Default `timezone` for queries.                                    |
| `rest.countryCode` | –                   | Default `countryCode` for queries.                                 |
| `rest.timeoutMs`   | `15000`             | Request timeout.                                                   |
| `rest.fetch`       | Global `fetch`      | Custom fetch implementation.                                       |

`getProvider()` returns the provider in use: `'native'` or `'rest'`. A failed native request doesn't switch to REST on its own.

### Errors

Every function rejects with a `WeatherKitError`:

| `code`                         | Meaning                                                                     |
| ------------------------------ | --------------------------------------------------------------------------- |
| `ERR_WEATHER_NOT_CONFIGURED`   | No native module and no usable `rest` configuration                         |
| `ERR_WEATHER_INVALID_ARGUMENT` | Wrong coordinates or range, or a missing `countryCode`                      |
| `ERR_WEATHER_UNAUTHORIZED`     | Missing entitlement or App Service (native), or a rejected token (REST)     |
| `ERR_WEATHER_RATE_LIMITED`     | Request limit exceeded                                                      |
| `ERR_WEATHER_NETWORK`          | No connection                                                               |
| `ERR_WEATHER_TIMEOUT`          | The request took too long                                                   |
| `ERR_WEATHER_REQUEST_FAILED`   | Another HTTP error, see `status`                                            |
| `ERR_WEATHER_INVALID_RESPONSE` | Unexpected answer, often a wrong `baseUrl`                                  |
| `ERR_WEATHER_UNKNOWN`          | Any other native error, see `cause`                                         |

## Troubleshooting

- **`ERR_WEATHER_UNAUTHORIZED` on iOS** (`WDSJWTAuthenticatorServiceListener`): enable WeatherKit under both Capabilities and App Services for the App ID, then rebuild. New settings can take a while to work.
- **`NOT_ENABLED` from REST**: the Team ID, Key ID or Services ID is wrong, or the key doesn't have WeatherKit enabled.

## Example

[`example`](example) is a small weather app built with this package only: city switcher, next-hour precipitation, hourly and 10-day forecasts, alerts and attribution.

```bash
npm install && npm run build
cd example && npm install --legacy-peer-deps
```

Try it with made-up weather, no Apple account needed:

```bash
npm run proxy:demo # in one terminal
npm run web        # in another
```

For real data on Android and web, copy `.env.proxy.example` to `.env.proxy`, fill it in and use `npm run proxy` instead.

On iOS the app uses the native framework. Set your own `bundleIdentifier` and `appleTeamId` in `example/app.json` and run `npm run ios`. To see REST data there, start the app with `EXPO_PUBLIC_WEATHER_PROVIDER=rest`.

## Releasing

1. Bump `version` in `package.json`, update `CHANGELOG.md` and merge to `main`.
2. Publish a GitHub release with a matching tag, e.g. `v1.0.1`.

The release workflow runs CI again and publishes to npm. Prereleases get the `next` tag.

## License

MIT © Jakub Cienciala
