import ExpoModulesCore
import Foundation
import WeatherKit

/// Maps system errors to the codes of the JS `WeatherKitError`.
func weatherException(from error: Error) -> Exception {
  let nsError = error as NSError

  // WeatherDaemon fails to authenticate when the app lacks the entitlement or the App ID lacks the
  // WeatherKit service. Its message doesn't say so.
  if nsError.domain.contains("JWTAuthenticator") || isPermissionDenied(error) {
    return Exception(
      name: "WeatherUnauthorizedException",
      description:
        "WeatherKit rejected this app. Check that it has the com.apple.developer.weatherkit entitlement "
        + "and that WeatherKit is enabled for its App ID, under both Capabilities and App Services. "
        + "New settings can take a while to work. (\(nsError.domain) \(nsError.code))",
      code: "ERR_WEATHER_UNAUTHORIZED"
    )
  }
  if nsError.domain == NSURLErrorDomain {
    let timedOut = nsError.code == NSURLErrorTimedOut
    return Exception(
      name: "WeatherNetworkException",
      description: error.localizedDescription,
      code: timedOut ? "ERR_WEATHER_TIMEOUT" : "ERR_WEATHER_NETWORK"
    )
  }
  return Exception(
    name: "WeatherException",
    description: "\(error.localizedDescription) (\(nsError.domain) \(nsError.code))",
    code: "ERR_WEATHER_UNKNOWN"
  )
}

private func isPermissionDenied(_ error: Error) -> Bool {
  if case WeatherError.permissionDenied = error {
    return true
  }
  return false
}
