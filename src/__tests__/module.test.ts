import { Platform } from "react-native";

const krakow = { latitude: 50.06, longitude: 19.94 };

function load(native: object | null) {
  jest.resetModules();
  jest.doMock("expo", () => ({ requireOptionalNativeModule: () => native }));
  return require("../index") as typeof import("../index");
}

const nativeModule = () => ({
  getWeatherQuery: jest.fn(async () => ({ current: { temperature: 21 } })),
  getWeatherAttribution: jest.fn(),
});

const restConfig = () => ({
  baseUrl: "https://proxy.test",
  fetch: jest.fn(
    async () => ({ ok: true, status: 200, text: async () => "{}" }) as Response,
  ),
});

// Browsers never have the native module, whatever the registry says.
const itNative = Platform.OS === "web" ? it.skip : it;

itNative("prefers the native module", async () => {
  const native = nativeModule();
  const kit = load(native);
  expect(kit.getProvider()).toBe("native");
  expect(await kit.default.getCurrentWeather(50.06, 19.94)).toEqual({
    temperature: 21,
  });
  expect(native.getWeatherQuery).toHaveBeenCalledWith({
    ...krakow,
    current: true,
  });
});

it("uses REST without the native module or when asked to", async () => {
  for (const [native, provider] of [
    [null, "auto"],
    [nativeModule(), "rest"],
  ] as const) {
    const kit = load(native);
    const rest = restConfig();
    kit.configure({ provider, rest });
    expect(kit.getProvider()).toBe("rest");
    await kit.getWeatherQuery({ ...krakow, daily: true });
    expect(rest.fetch).toHaveBeenCalledTimes(1);
  }
});

it("fails clearly when native is forced but missing", async () => {
  const kit = load(null);
  kit.configure({ provider: "native" });
  await expect(kit.getWeatherQuery(krakow)).rejects.toMatchObject({
    code: "ERR_WEATHER_NOT_CONFIGURED",
  });
});

it("rejects invalid input before any request", async () => {
  const native = nativeModule();
  const kit = load(native);
  const invalid = [
    { latitude: 91, longitude: 0 },
    { latitude: 0, longitude: NaN },
    { ...krakow, hourlyRange: { start: 2, end: 1 } },
    { ...krakow, dailyRange: { start: Date.now(), end: Date.now() + 1 } },
  ];
  for (const options of invalid) {
    await expect(kit.getWeatherQuery(options)).rejects.toMatchObject({
      code: "ERR_WEATHER_INVALID_ARGUMENT",
    });
  }
  expect(native.getWeatherQuery).not.toHaveBeenCalled();
});

itNative("gives native errors the shared shape", async () => {
  const native = nativeModule();
  const kit = load(native);
  const cases = [
    [
      { code: "ERR_WEATHER_UNAUTHORIZED", message: "No entitlement" },
      "ERR_WEATHER_UNAUTHORIZED",
    ],
    [new Error("Boom"), "ERR_WEATHER_UNKNOWN"],
  ] as const;
  for (const [thrown, code] of cases) {
    native.getWeatherQuery.mockRejectedValueOnce(thrown);
    const error = await kit.getWeatherQuery(krakow).catch((reason) => reason);
    expect(error).toBeInstanceOf(kit.WeatherKitError);
    expect(error).toMatchObject({
      code,
      message: thrown.message,
      cause: thrown,
    });
  }
});
