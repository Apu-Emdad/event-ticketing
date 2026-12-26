import { ROLE, type RoleName } from './roles';
import { ROUTES } from './routes';

export interface NavItem {
  label: string;
  url: string;
}

// this only hides links, the API guards the data
export const NAV_ITEMS: Record<RoleName, NavItem[]> = {
  [ROLE.CUSTOMER]: [
    { label: 'Seat map', url: ROUTES.seats },
    { label: 'My booking', url: ROUTES.bookings },
  ],
  [ROLE.ORGANIZER]: [{ label: 'Dashboard', url: ROUTES.dashboard }],
};
