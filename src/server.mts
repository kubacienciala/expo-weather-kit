// Runs on your server (Expo Router API routes, Cloudflare Workers, Next.js, Node 20+), never in the
// app: it needs the WeatherKit private key. Uses only Web APIs and has no dependencies.

const APPLE_API = 'https://weatherkit.apple.com/api/v1';

export type WeatherKitCredentials = {
  /** Apple Developer Team ID */
  teamId: string;
  /** Services ID registered for WeatherKit, e.g. `com.example.weatherkit-client` */
  serviceId: string;
  /** ID of the WeatherKit key */
  keyId: string;
  /** Contents of the `.p8` file. Escaped `\n` from environment variables is accepted. */
  privateKey: string;
};

export type WeatherKitHandlerOptions = WeatherKitCredentials & {
  /** Origins allowed to call the proxy from a browser, or `'*'`. Defaults to same origin only. */
  allowedOrigins?: string[] | '*';
  /**
   * Return `false` to reject a request with 401. CORS doesn't stop non-browser clients, so use this
   * for your own auth or rate limiting: every request counts towards your WeatherKit quota.
   */
  authorize?: (request: Request) => boolean | Promise<boolean>;
  /** `Cache-Control` for successful answers. Defaults to 5 minutes. */
  cacheControl?: string;
};

function base64Url(data: string | ArrayBuffer): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function importPrivateKey(pem: string): Promise<CryptoKey> {
  const base64 = pem
    .replace(/\\n/g, '\n')
    .replace(/-----[A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  return crypto.subtle.importKey('pkcs8', bytes, { name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
  ]);
}

/** Signs a WeatherKit developer token (ES256 JWT). */
export async function createWeatherKitToken(
  credentials: WeatherKitCredentials,
  { expiresInSeconds = 3600 }: { expiresInSeconds?: number } = {}
): Promise<string> {
  const { teamId, serviceId, keyId, privateKey } = credentials;
  const issuedAt = Math.floor(Date.now() / 1000);
  const header = { alg: 'ES256', kid: keyId, id: `${teamId}.${serviceId}` };
  const payload = {
    iss: teamId,
    iat: issuedAt,
    exp: issuedAt + expiresInSeconds,
    sub: serviceId,
  };
  const content = `${base64Url(JSON.stringify(header))}.${base64Url(JSON.stringify(payload))}`;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    await importPrivateKey(privateKey),
    new TextEncoder().encode(content)
  );
  return `${content}.${base64Url(signature)}`;
}

const COORDINATES = String.raw`-?\d+(?:\.\d+)?/-?\d+(?:\.\d+)?`;
const ROUTE = new RegExp(`/(weather/[A-Za-z0-9-]+/${COORDINATES}|availability/${COORDINATES})/?$`);
const QUERY_PARAMS = [
  'country',
  'countryCode',
  'currentAsOf',
  'dailyEnd',
  'dailyStart',
  'dataSets',
  'hourlyEnd',
  'hourlyStart',
  'timezone',
];

/**
 * Creates a `Request → Response` proxy for the WeatherKit REST API. Mount it on a catch-all route
 * and pass that route's URL to the app as `rest.baseUrl`.
 */
export function createWeatherKitHandler(
  options: WeatherKitHandlerOptions
): (request: Request) => Promise<Response> {
  const { allowedOrigins = [], authorize } = options;
  const cacheControl =
    options.cacheControl ?? `${authorize ? 'private' : 'public'}, max-age=300`;

  const lifetime = 3600;
  let cached: { token: Promise<string>; renewAt: number } | undefined;
  const getToken = () => {
    if (!cached || Date.now() >= cached.renewAt) {
      const token = createWeatherKitToken(options, { expiresInSeconds: lifetime });
      cached = { token, renewAt: Date.now() + (lifetime - 300) * 1000 };
      // Don't keep a failed signature around.
      token.catch(() => (cached = undefined));
    }
    return cached.token;
  };

  return async (request) => {
    const origin = request.headers.get('Origin');
    const headers = new Headers();
    if (allowedOrigins === '*') {
      headers.set('Access-Control-Allow-Origin', '*');
    } else {
      headers.set('Vary', 'Origin');
      if (origin && allowedOrigins.includes(origin)) {
        headers.set('Access-Control-Allow-Origin', origin);
      }
    }
    const fail = (status: number, reason: string) => {
      headers.set('Cache-Control', 'no-store');
      return Response.json({ reason }, { status, headers });
    };

    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Methods', 'GET');
      headers.set(
        'Access-Control-Allow-Headers',
        request.headers.get('Access-Control-Request-Headers') ?? ''
      );
      headers.set('Access-Control-Max-Age', '86400');
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'GET') return fail(405, 'METHOD_NOT_ALLOWED');
    if (authorize && !(await authorize(request))) return fail(401, 'UNAUTHORIZED');

    const url = new URL(request.url);
    const route = ROUTE.exec(url.pathname)?.[1];
    if (!route) return fail(404, 'NOT_FOUND');

    const query = new URLSearchParams();
    for (const name of QUERY_PARAMS) {
      const value = url.searchParams.get(name);
      if (value) query.set(name, value);
    }

    let upstream: Response;
    try {
      upstream = await fetch(`${APPLE_API}/${route}?${query}`, {
        headers: { Authorization: `Bearer ${await getToken()}` },
      });
    } catch (error) {
      console.error('WeatherKit proxy request failed', error);
      return fail(502, 'UPSTREAM_UNREACHABLE');
    }

    headers.set('Content-Type', upstream.headers.get('Content-Type') ?? 'application/json');
    headers.set('Cache-Control', upstream.ok ? cacheControl : 'no-store');
    return new Response(upstream.body, { status: upstream.status, headers });
  };
}
