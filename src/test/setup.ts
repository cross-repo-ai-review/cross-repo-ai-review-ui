import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach } from 'vitest';
import { server } from '../mocks/server';

// Listening happens here, at set-up time, not in `beforeAll`: the API client captures the global
// `Request` when its module loads, and the mock server replaces it, so it must be listening first.
// An unhandled request is a test bug: fail instead of reaching a real network.
server.listen({ onUnhandledFrame: 'error' });
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());
