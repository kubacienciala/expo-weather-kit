import CoreLocation
import ExpoModulesCore
import WeatherKit

struct DateRange: Record {
  @Field var start: Double = 0
  @Field var end: Double = 0

  var startDate: Date { Date(timeIntervalSince1970: start) }
  var endDate: Date { Date(timeIntervalSince1970: end) }
}

struct WeatherOptions: Record {
  @Field var latitude: Double = 0
  @Field var longitude: Double = 0
  @Field var current: Bool = false
  @Field var hourly: Bool = false
  @Field var daily: Bool = false
  @Field var minute: Bool = false
  @Field var alerts: Bool = false
  @Field var availability: Bool = false
  @Field var hourlyRange: DateRange?
  @Field var dailyRange: DateRange?
}

public class ExpoWeatherKitModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ExpoWeatherKit")

    AsyncFunction("getWeatherQuery") { (options: WeatherOptions) async throws -> [String: Any] in
      do {
        return try await fetchWeather(options)
      } catch {
        throw weatherException(from: error)
      }
    }

    AsyncFunction("getWeatherAttribution") { () async throws -> [String: Any] in
      do {
        return try await WeatherService.shared.attribution.asJson()
      } catch {
        throw weatherException(from: error)
      }
    }
  }
}

/// Requests the selected data sets concurrently.
private func fetchWeather(_ options: WeatherOptions) async throws -> [String: Any] {
  let location = CLLocation(latitude: options.latitude, longitude: options.longitude)
  let service = WeatherService.shared

  let hourlyQuery: WeatherQuery<Forecast<HourWeather>>? =
    options.hourlyRange.map { .hourly(startDate: $0.startDate, endDate: $0.endDate) }
    ?? (options.hourly ? .hourly : nil)
  let dailyQuery: WeatherQuery<Forecast<DayWeather>>? =
    options.dailyRange.map { .daily(startDate: $0.startDate, endDate: $0.endDate) }
    ?? (options.daily ? .daily : nil)

  async let current = fetch(options.current ? .current : nil, for: location, from: service)
  async let hourly = fetch(hourlyQuery, for: location, from: service)
  async let daily = fetch(dailyQuery, for: location, from: service)
  async let minute = fetch(options.minute ? .minute : nil, for: location, from: service)
  async let alerts = fetch(options.alerts ? .alerts : nil, for: location, from: service)
  async let availability = fetch(
    options.availability ? .availability : nil, for: location, from: service)

  var result: [String: Any] = [:]
  result["current"] = try await current?.asJson()
  result["hourly"] = try await hourly?.forecast.map { $0.asJson() }
  result["daily"] = try await daily?.forecast.map { $0.asJson() }
  // The inner optional is nil where Apple doesn't offer the data set.
  if let forecast = try await minute {
    result["minute"] = forecast?.forecast.map { $0.asJson() } ?? NSNull()
  }
  if let list = try await alerts {
    result["alerts"] = (list ?? []).map { $0.asJson() }
  }
  result["availability"] = try await availability?.asJson()
  return result
}

private func fetch<T: Sendable>(
  _ query: WeatherQuery<T>?, for location: CLLocation, from service: WeatherService
) async throws -> T? {
  guard let query else {
    return nil
  }
  return try await service.weather(for: location, including: query)
}
