import { useAuth } from '../../hooks/useAuth';
import RouteRedirect, { RouteAuthLoading } from './RouteRedirect';

/**
 * Route wrapper for guest-only auth pages; redirects signed-in users to Dashboard.
 */
export default function PublicOnlyRoute({ children, redirectTo = 'dashboard' }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <RouteAuthLoading />;
  }

  if (user) {
    return <RouteRedirect to={redirectTo} />;
  }

  return children;
}
