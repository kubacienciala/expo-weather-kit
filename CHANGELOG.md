# Changelog

## 1.0.0

### Added

- Android, web and Expo Go support through the WeatherKit REST API: `configure()` and `getProvider()`.
- `expo-weather-kit/server` with `createWeatherKitHandler()` (proxy) and `createWeatherKitToken()`.
- Config plugin that adds the WeatherKit entitlement.
- `WeatherKitError` with stable codes, the same on every platform.
- Current conditions: feels-like temperature, dew point, cloud cover, daylight, pressure trend, UV category, wind gust and compass direction, precipitation intensity, symbol name.
- Hourly forecast: precipitation amount, wind compass direction.
- Daily forecast: precipitation, snowfall, UV index, sun and moon events, day and night parts, symbol name.
- Minute forecast: precipitation type.
- `conditionDescription` with display text.

### Changed

- **Breaking:** `condition` in current weather is now a code (`mostlyCloudy`), as in the other forecasts. Use `conditionDescription` for the previous text.
- **Breaking:** `windDirection` can be `undefined`, because REST doesn't always report it.
- **Breaking:** failed minute, alert and availability requests now reject. They used to look like "no alerts".
- Data sets are fetched in parallel.
- Units no longer depend on what WeatherKit returns: always °C, km/h, mbar, m, mm and mm/h.

### Fixed

- Minute forecasts described snow, sleet and hail as `Rain`.
- The Android module contained only template code, and importing the package on web crashed.
