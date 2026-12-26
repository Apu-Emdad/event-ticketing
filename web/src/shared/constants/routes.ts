import { ROLE, type RoleName } from './roles';

export const ROUTES = {
  login: '/login',
  seats: '/',
  checkout: '/checkout/:bookingUid',
  bookings: '/bookings',
  dashboard: '/dashboard',
} as const;

export const HOME: Record<RoleName, string> = {
  [ROLE.CUSTOMER]: ROUTES.seats,
  [ROLE.ORGANIZER]: ROUTES.dashboard,
};
