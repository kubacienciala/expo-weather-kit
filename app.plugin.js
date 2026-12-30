const {
  createRunOncePlugin,
  withEntitlementsPlist,
} = require("expo/config-plugins");

const pkg = require("./package.json");

/** Adds the WeatherKit entitlement to the iOS app. */
const withWeatherKit = (config) =>
  withEntitlementsPlist(config, (mod) => {
    mod.modResults["com.apple.developer.weatherkit"] = true;
    return mod;
  });

module.exports = createRunOncePlugin(withWeatherKit, pkg.name, pkg.version);
