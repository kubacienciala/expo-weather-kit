// Local WeatherKit proxy for the example. Run `npm run proxy` after filling in `.env.proxy`, or
// `npm run proxy:demo` to get made-up weather without any credentials.
import { createServer } from 'node:http';
import { Readable } from 'node:stream';

import { createWeatherKitHandler } from '../build/server.mjs';
import { sampleWeather } from './sample-weather.mjs';

const { APPLE_TEAM_ID, WEATHERKIT_SERVICE_ID, WEATHERKIT_KEY_ID, WEATHERKIT_PRIVATE_KEY } =
  process.env;
const PORT = Number(process.env.PORT ?? 8787);

const CORS = { 'Access-Control-Allow-Origin': '*' };
const demoHandler = async (request) => Response.json(sampleWeather(request.url), { headers: CORS });
const realHandler = createWeatherKitHandler({
  teamId: APPLE_TEAM_ID,
  serviceId: WEATHERKIT_SERVICE_ID,
  keyId: WEATHERKIT_KEY_ID,
  privateKey: WEATHERKIT_PRIVATE_KEY,
  // Development only: use your own origins in production.
  allowedOrigins: '*',
});

const handler = process.argv.includes('--demo') ? demoHandler : realHandler;

createServer(async (req, res) => {
  const request = new Request(`http://${req.headers.host}${req.url}`, {
    method: req.method,
    headers: req.headers,
  });
  const response = await handler(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  if (response.body) Readable.fromWeb(response.body).pipe(res);
  else res.end();
}).listen(PORT, () => console.log(`WeatherKit proxy: http://localhost:${PORT}`));
