import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { routes } from '@/app/router';
import { API, testUser } from '@/test/handlers';
import { server } from '@/test/server';
import { renderRoutes } from '@/test/utils';
const guest = {
  auth: { user: null, accessToken: null, status: 'guest' as const },
};

describe('LoginForm', () => {
  it('shows required errors when submitted empty', async () => {
    renderRoutes(routes, { route: '/login', preloadedState: guest });
    await userEvent.click(screen.getByRole('button', { name: /log in/i }));

    expect(
      await screen.findByText('User name or email is required'),
    ).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
  });

  it('logs in, stores the session and opens the seat map for a customer', async () => {
    const { store } = renderRoutes(routes, {
      route: '/login',
      preloadedState: guest,
    });

    await userEvent.type(
      screen.getByLabelText(/user name or email/i),
      'maya_r',
    );
    await userEvent.type(screen.getByLabelText(/^password/i), 'correct-horse');
    await userEvent.click(screen.getByRole('button', { name: /log in/i }));

    expect(
      await screen.findByRole('heading', { name: 'Seat map' }),
    ).toBeInTheDocument();
    expect(store.getState().auth).toMatchObject({
      user: testUser,
      accessToken: 'token',
      status: 'authenticated',
    });
  });

  it('goes back to the page that needed the login', async () => {
    renderRoutes(routes, { route: '/bookings', preloadedState: guest });

    await userEvent.type(
      await screen.findByLabelText(/user name or email/i),
      'maya_r',
    );
    await userEvent.type(screen.getByLabelText(/^password/i), 'correct-horse');
    await userEvent.click(screen.getByRole('button', { name: /log in/i }));

    expect(
      await screen.findByRole('heading', { name: 'My booking' }),
    ).toBeInTheDocument();
  });

  it('opens the dashboard for an organizer', async () => {
    server.use(
      http.post(`${API}/auth/login`, () =>
        HttpResponse.json({
          status: 200,
          message: 'Login successful',
          data: {
            accessToken: 'token',
            user: { ...testUser, role: 'ORGANIZER' },
          },
        }),
      ),
    );
    renderRoutes(routes, { route: '/login', preloadedState: guest });

    await userEvent.type(
      screen.getByLabelText(/user name or email/i),
      'organizer',
    );
    await userEvent.type(screen.getByLabelText(/^password/i), 'correct-horse');
    await userEvent.click(screen.getByRole('button', { name: /log in/i }));

    expect(
      await screen.findByRole('heading', { name: 'Organizer dashboard' }),
    ).toBeInTheDocument();
  });

  it('shows the API message when the login fails', async () => {
    server.use(
      http.post(`${API}/auth/login`, () =>
        HttpResponse.json(
          { status: 401, message: 'Invalid credentials' },
          { status: 401 },
        ),
      ),
    );
    const { store } = renderRoutes(routes, {
      route: '/login',
      preloadedState: guest,
    });

    await userEvent.type(
      screen.getByLabelText(/user name or email/i),
      'maya_r',
    );
    await userEvent.type(screen.getByLabelText(/^password/i), 'wrong-password');
    await userEvent.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
    expect(store.getState().auth.accessToken).toBeNull();
  });
});
