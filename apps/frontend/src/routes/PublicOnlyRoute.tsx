import { Navigate, Outlet } from 'react-router-dom';
import { LoadingScreen } from '../components/ui/Spinner';
import { useAuth } from '../hooks/useAuth';
import { getRoleDashboardPath } from '../utils/rolePaths';

export function PublicOnlyRoute() {
  const { user, isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return <LoadingScreen message="Checking session..." />;
  }

  if (isAuthenticated && user) {
    return <Navigate to={getRoleDashboardPath(user.role)} replace />;
  }

  return <Outlet />;
}
