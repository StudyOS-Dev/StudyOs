import { useAuth } from '../../hooks/useAuth';
import RouteRedirect, { RouteAuthLoading } from './RouteRedirect';

/**
 * Route wrapper ensuring the user has an active session before rendering children.
 */
export default function ProtectedRoute({ children, redirectTo = 'login' }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <RouteAuthLoading />;
  }

  if (!user) {
    return <RouteRedirect to={redirectTo} />;
  }

  return children;
}
