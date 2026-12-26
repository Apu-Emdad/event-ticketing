import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { routes } from '@/app/router';
import type { AuthUser } from '@/shared/api/types';
import { ROLE, type RoleName } from '@/shared/constants/roles';
import { testUser } from '@/test/handlers';
import { renderRoutes } from '@/test/utils';

const session = (role: RoleName) => ({
  auth: {
    user: { ...testUser, role } satisfies AuthUser,
    accessToken: 'token',
    status: 'authenticated' as const,
  },
});
const guest = {
  auth: { user: null, accessToken: null, status: 'guest' as const },
};
const heading = (name: string) => screen.findByRole('heading', { name });

describe('route guards', () => {
  it.each(['/', '/checkout', '/bookings', '/dashboard'])(
    'sends a guest from %s to the login page',
    async (route) => {
      renderRoutes(routes, { route, preloadedState: guest });
      expect(await heading('Welcome back')).toBeInTheDocument();
    },
  );

  it.each([
    [ROLE.CUSTOMER, '/', 'Seat map'],
    [ROLE.CUSTOMER, '/bookings', 'My booking'],
    [ROLE.ORGANIZER, '/dashboard', 'Organizer dashboard'],
  ])('lets a %s open %s', async (role, route, title) => {
    renderRoutes(routes, { route, preloadedState: session(role) });
    expect(await heading(title)).toBeInTheDocument();
  });

  it.each([
    [ROLE.CUSTOMER, '/dashboard', 'Seat map'],
    [ROLE.CUSTOMER, '/login', 'Seat map'],
    [ROLE.ORGANIZER, '/bookings', 'Organizer dashboard'],
    [ROLE.ORGANIZER, '/login', 'Organizer dashboard'],
  ])('sends a %s from %s to their first page', async (role, route, title) => {
    renderRoutes(routes, { route, preloadedState: session(role) });
    expect(await heading(title)).toBeInTheDocument();
  });

  it('shows only the links of the role', async () => {
    renderRoutes(routes, {
      route: '/dashboard',
      preloadedState: session(ROLE.ORGANIZER),
    });
    expect(
      await screen.findByRole('link', { name: 'Dashboard' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'My booking' })).toBeNull();
  });
});
