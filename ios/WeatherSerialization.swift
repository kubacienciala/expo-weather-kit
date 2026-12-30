import Foundation
import WeatherKit

// Everything is converted to fixed metric units, the same ones the REST API uses, so that results
// don't depend on the platform.

private let isoFormatter = ISO8601DateFormatter()

private extension Measurement where UnitType == UnitTemperature {
  var celsius: Double { converted(to: .celsius).value }
}

private extension Measurement where UnitType == UnitSpeed {
  var kilometersPerHour: Double { converted(to: .kilometersPerHour).value }

  /// WeatherKit reports precipitation intensity in its own `mm/h` unit.
  var millimetersPerHour: Double {
    unit.symbol == "mm/h" ? value : converted(to: .metersPerSecond).value * 3_600_000
  }
}

private extension Measurement where UnitType == UnitLength {
  var millimeters: Double { converted(to: .millimeters).value }
  var meters: Double { converted(to: .meters).value }
}

private extension Wind {
  func asJson() -> [String: Any] {
    var result: [String: Any] = [
      "windSpeed": speed.kilometersPerHour,
      "windSpeedUnit": "km/h",
      "windDirection": direction.converted(to: .degrees).value,
      "windCompassDirection": compassDirection.rawValue
    ]
    if let gust {
      result["windGust"] = gust.kilometersPerHour
      result["windGustUnit"] = "km/h"
    }
    return result
  }
}

extension CurrentWeather {
  func asJson() -> [String: Any] {
    let result: [String: Any] = [
      "date": isoFormatter.string(from: date),
      "temperature": temperature.celsius,
      "temperatureUnit": "°C",
      "apparentTemperature": apparentTemperature.celsius,
      "apparentTemperatureUnit": "°C",
      "dewPoint": dewPoint.celsius,
      "dewPointUnit": "°C",
      "condition": condition.rawValue,
      "conditionDescription": condition.description,
      "symbolName": symbolName,
      "humidity": humidity,
      "cloudCover": cloudCover,
      "isDaylight": isDaylight,
      "pressure": pressure.converted(to: .millibars).value,
      "pressureUnit": "mbar",
      "pressureTrend": pressureTrend.rawValue,
      "visibility": visibility.meters,
      "visibilityUnit": "m",
      "uvIndex": uvIndex.value,
      "uvIndexCategory": uvIndex.category.rawValue,
      "precipitationIntensity": precipitationIntensity.millimetersPerHour,
      "precipitationIntensityUnit": "mm/h"
    ]
    return result.merging(wind.asJson()) { current, _ in current }
  }
}

extension HourWeather {
  func asJson() -> [String: Any] {
    let result: [String: Any] = [
      "date": date.timeIntervalSince1970,
      "temperature": temperature.celsius,
      "temperatureUnit": "°C",
      "apparentTemperature": apparentTemperature.celsius,
      "apparentTemperatureUnit": "°C",
      "dewPoint": dewPoint.celsius,
      "dewPointUnit": "°C",
      "condition": condition.rawValue,
      "conditionDescription": condition.description,
      "symbolName": symbolName,
      "humidity": humidity,
      "cloudCover": cloudCover,
      "isDaylight": isDaylight,
      "pressure": pressure.converted(to: .millibars).value,
      "pressureUnit": "mbar",
      "pressureTrend": pressureTrend.rawValue,
      "visibility": visibility.meters,
      "visibilityUnit": "m",
      "uvIndex": uvIndex.value,
      "uvIndexCategory": uvIndex.category.rawValue,
      "precipitation": precipitation.rawValue,
      "precipitationChance": precipitationChance,
      "precipitationAmount": precipitationAmount.millimeters,
      "precipitationAmountUnit": "mm"
    ]
    return result.merging(wind.asJson()) { current, _ in current }
  }
}

extension DayWeather {
  func asJson() -> [String: Any] {
    var result: [String: Any] = [
      "date": date.timeIntervalSince1970,
      "high": highTemperature.celsius,
      "highUnit": "°C",
      "low": lowTemperature.celsius,
      "lowUnit": "°C",
      "condition": condition.rawValue,
      "conditionDescription": condition.description,
      "symbolName": symbolName,
      "precipitation": precipitation.rawValue,
      "precipitationChance": precipitationChance,
      "precipitationAmountUnit": "mm",
      "snowfallAmountUnit": "mm",
      "uvIndex": uvIndex.value,
      "uvIndexCategory": uvIndex.category.rawValue,
      "moonPhase": moon.phase.rawValue
    ]

    if #available(iOS 18.0, tvOS 18.0, *) {
      result["precipitationAmount"] = precipitationAmountByType.precipitation.millimeters
      result["snowfallAmount"] = precipitationAmountByType.snowfallAmount.amount.millimeters
      result["daytimeForecast"] = daytimeForecast.asJson()
      result["overnightForecast"] = overnightForecast.asJson()
    } else {
      result["precipitationAmount"] = precipitationAmount.millimeters
      result["snowfallAmount"] = snowfallAmount.millimeters
    }

    let events: [String: Date?] = [
      "sunrise": sun.sunrise,
      "sunset": sun.sunset,
      "solarNoon": sun.solarNoon,
      "solarMidnight": sun.solarMidnight,
      "civilDawn": sun.civilDawn,
      "civilDusk": sun.civilDusk,
      "nauticalDawn": sun.nauticalDawn,
      "nauticalDusk": sun.nauticalDusk,
      "astronomicalDawn": sun.astronomicalDawn,
      "astronomicalDusk": sun.astronomicalDusk,
      "moonrise": moon.moonrise,
      "moonset": moon.moonset
    ]
    for (name, date) in events {
      if let date {
        result[name] = date.timeIntervalSince1970
      }
    }
    return result
  }
}

@available(iOS 18.0, tvOS 18.0, *)
private extension DayPartForecast {
  func asJson() -> [String: Any] {
    [
      "condition": condition.rawValue,
      "conditionDescription": condition.description,
      "cloudCover": cloudCover,
      "precipitation": precipitation.rawValue,
      "precipitationChance": precipitationChance,
      "precipitationAmount": precipitationAmountByType.precipitation.millimeters,
      "precipitationAmountUnit": "mm",
      "snowfallAmount": precipitationAmountByType.snowfallAmount.amount.millimeters,
      "snowfallAmountUnit": "mm",
      "windSpeed": wind.speed.kilometersPerHour,
      "windSpeedUnit": "km/h",
      "windDirection": wind.direction.converted(to: .degrees).value
    ]
  }
}

extension MinuteWeather {
  func asJson() -> [String: Any] {
    [
      "date": date.timeIntervalSince1970,
      "precipitation": precipitation.rawValue,
      "precipitationDescription": precipitation.rawValue.capitalized,
      "precipitationChance": precipitationChance,
      "precipitationIntensity": precipitationIntensity.millimetersPerHour,
      "precipitationIntensityUnit": "mm/h"
    ]
  }
}

extension WeatherAlert {
  func asJson() -> [String: Any] {
    var result: [String: Any] = [
      "summary": summary,
      "severity": severity.rawValue,
      "source": source,
      "detailsURL": detailsURL.absoluteString
    ]
    if let region {
      result["region"] = region
    }
    return result
  }
}

extension WeatherAvailability {
  func asJson() -> [String: Any] {
    [
      "alertAvailability": alertAvailability.rawValue,
      "minuteAvailability": minuteAvailability.rawValue
    ]
  }
}

extension WeatherAttribution {
  func asJson() -> [String: Any] {
    var legalText = ""
    if #available(iOS 16.4, tvOS 16.4, *) {
      legalText = legalAttributionText
    }
    return [
      "serviceName": serviceName,
      "legalPageURL": legalPageURL.absoluteString,
      "legalAttributionText": legalText,
      "combinedMarkDarkURL": combinedMarkDarkURL.absoluteString,
      "combinedMarkLightURL": combinedMarkLightURL.absoluteString,
      "squareMarkURL": squareMarkURL.absoluteString
    ]
  }
}
