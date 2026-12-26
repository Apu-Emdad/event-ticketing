import { Navigate, Outlet, useLocation } from 'react-router';
import { useAppSelector } from '@/app/store/hooks';
import { PageLoader } from '@/shared/components/ui/PageLoader';
import type { RoleName } from '@/shared/constants/roles';
import { HOME, ROUTES } from '@/shared/constants/routes';

export const RequireAuth = () => {
  const status = useAppSelector((state) => state.auth.status);
  const location = useLocation();

  if (status === 'loading') return <PageLoader />;
  if (status === 'guest') {
    return (
      <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />
    );
  }
  return <Outlet />;
};

export const GuestOnly = () => {
  const { status, user } = useAppSelector((state) => state.auth);
  const location = useLocation();
  // the page that needed the login
  const from = (location.state as { from?: string } | null)?.from;

  if (status === 'loading') return <PageLoader />;
  if (user) return <Navigate to={from ?? HOME[user.role]} replace />;
  return <Outlet />;
};

// this only hides the UI, the API guards the data
export const RequireRole = ({ role }: { role: RoleName }) => {
  const user = useAppSelector((state) => state.auth.user);

  if (!user) return <Navigate to={ROUTES.login} replace />;
  if (user.role !== role) return <Navigate to={HOME[user.role]} replace />;
  return <Outlet />;
};
