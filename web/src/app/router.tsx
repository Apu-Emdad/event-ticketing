import { createBrowserRouter, type RouteObject } from 'react-router';
import {
  GuestOnly,
  RequireAuth,
  RequireRole,
} from '@/features/auth/guards/guards';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { BookingsPage } from '@/features/bookings/pages/BookingsPage';
import { CheckoutPage } from '@/features/checkout/pages/CheckoutPage';
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage';
import { SeatMapPage } from '@/features/seats/pages/SeatMapPage';
import { AppLayout } from '@/shared/components/layout/AppLayout';
import { ROLE } from '@/shared/constants/roles';
import { ROUTES } from '@/shared/constants/routes';
import { NotFoundPage } from './NotFoundPage';

export const routes: RouteObject[] = [
  {
    element: <GuestOnly />,
    children: [{ path: ROUTES.login, element: <LoginPage /> }],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            element: <RequireRole role={ROLE.CUSTOMER} />,
            children: [
              { path: ROUTES.seats, element: <SeatMapPage /> },
              { path: ROUTES.checkout, element: <CheckoutPage /> },
              { path: ROUTES.bookings, element: <BookingsPage /> },
            ],
          },
          {
            element: <RequireRole role={ROLE.ORGANIZER} />,
            children: [{ path: ROUTES.dashboard, element: <DashboardPage /> }],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
];

export const router = createBrowserRouter(routes);
