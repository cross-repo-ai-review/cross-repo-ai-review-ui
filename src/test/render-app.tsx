import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { Providers, makeQueryClient } from '../app/providers';
import { routes } from '../app/routes';

// The whole app (providers, shell, routes) at an address, against the mock server.
export function renderApp(path = '/', appRoutes = routes) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path] });
  return render(
    <Providers client={makeQueryClient()}>
      <RouterProvider router={router} />
    </Providers>,
  );
}

// The app shows a status until `GET /api/v1/me` answers; wait for the shell before acting.
export const signedIn = () => screen.findByRole('navigation', { name: 'Main' });
