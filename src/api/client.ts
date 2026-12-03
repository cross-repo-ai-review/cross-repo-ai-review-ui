import createClient from 'openapi-fetch';
import type { paths } from './schema';

// Same origin as the page: in development Vite proxies /api and /auth to the hub, in production
// the static build is served next to it. The session cookie is sent by the browser on its own.
// The origin is spelled out because `Request` does not accept a relative URL outside a browser page.
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  credentials: 'same-origin',
});
