import {
  createWeatherKitHandler,
  createWeatherKitToken,
} from "expo-weather-kit/server";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import { afterEach, mock, test } from "node:test";

const { privateKey, publicKey } = generateKeyPairSync("ec", {
  namedCurve: "P-256",
});
const credentials = {
  teamId: "TEAM123456",
  serviceId: "com.example.weather",
  keyId: "KEY1234567",
  privateKey: privateKey.export({ type: "pkcs8", format: "pem" }),
};
const decode = (part) => JSON.parse(Buffer.from(part, "base64url").toString());
const get = (path, init) =>
  new Request(`https://app.test/api/weather/${path}`, init);
const mockApple = (respond = () => Response.json({ ok: true })) =>
  mock.method(globalThis, "fetch", async (...args) => respond(...args));

afterEach(() => mock.restoreAll());

test("signs a token that Apple can verify", async () => {
  const token = await createWeatherKitToken(credentials);
  const [header, payload, signature] = token.split(".");
  assert.deepEqual(decode(header), {
    alg: "ES256",
    kid: "KEY1234567",
    id: "TEAM123456.com.example.weather",
  });
  const claims = decode(payload);
  assert.deepEqual(Object.keys(claims), ["iss", "iat", "exp", "sub"]);
  assert.equal(claims.exp - claims.iat, 3600);
  assert.ok(
    verify(
      "sha256",
      Buffer.from(`${header}.${payload}`),
      { key: publicKey, dsaEncoding: "ieee-p1363" },
      Buffer.from(signature, "base64url"),
    ),
  );
});

test("accepts a key with escaped newlines", async () => {
  await createWeatherKitToken({
    ...credentials,
    privateKey: credentials.privateKey.replace(/\n/g, "\\n"),
  });
});

test("forwards known parameters with a cached token", async () => {
  const apple = mockApple();
  const handler = createWeatherKitHandler(credentials);
  const path =
    "weather/pl/50.06/-19.94?dataSets=currentWeather&timezone=Europe%2FWarsaw&evil=1";
  const response = await handler(get(path));
  await handler(get(path));

  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get("Cache-Control"), "public, max-age=300");
  const [first, second] = apple.mock.calls.map((call) => call.arguments);
  assert.equal(
    first[0],
    "https://weatherkit.apple.com/api/v1/weather/pl/50.06/-19.94?dataSets=currentWeather&timezone=Europe%2FWarsaw",
  );
  assert.match(first[1].headers.Authorization, /^Bearer /);
  assert.equal(first[1].headers.Authorization, second[1].headers.Authorization);
});

test("rejects other paths, methods and unauthorized callers", async () => {
  const apple = mockApple();
  const handler = createWeatherKitHandler(credentials);
  for (const path of [
    "weatherAlert/en/1",
    "weather/en/%2e%2e%2f/1/2",
    "weather/en/1/2/3",
  ]) {
    assert.equal((await handler(get(path))).status, 404, path);
  }
  assert.equal(
    (await handler(get("weather/en/1/2", { method: "POST" }))).status,
    405,
  );
  const locked = createWeatherKitHandler({
    ...credentials,
    authorize: () => false,
  });
  assert.equal((await locked(get("weather/en/1/2"))).status, 401);
  assert.equal(apple.mock.callCount(), 0);
});

test("answers CORS only for allowed origins", async () => {
  mockApple();
  const handler = createWeatherKitHandler({
    ...credentials,
    allowedOrigins: ["https://ok.test"],
  });
  const originFor = async (Origin, method) =>
    (
      await handler(get("weather/en/1/2", { method, headers: { Origin } }))
    ).headers.get("Access-Control-Allow-Origin");
  assert.equal(
    await originFor("https://ok.test", "OPTIONS"),
    "https://ok.test",
  );
  assert.equal(await originFor("https://ok.test", "GET"), "https://ok.test");
  assert.equal(await originFor("https://bad.test", "GET"), null);
});

test("passes on errors without caching them", async () => {
  mockApple(() => Response.json({ reason: "NOT_ENABLED" }, { status: 401 }));
  const handler = createWeatherKitHandler(credentials);
  const denied = await handler(get("weather/en/1/2"));
  assert.equal(denied.status, 401);
  assert.equal(denied.headers.get("Cache-Control"), "no-store");

  mock.restoreAll();
  mock.method(console, "error", () => {});
  mockApple(() => Promise.reject(new Error("offline")));
  assert.equal((await handler(get("weather/en/1/2"))).status, 502);
});
