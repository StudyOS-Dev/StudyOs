import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { getRouteConfig, getRouteHref } from '../../config/routes';

/**
 * Centered loading state used by route guards while session status resolves.
 */
export function RouteAuthLoading() {
  return (
    <div className="min-h-screen bg-[#0b1326] text-[#dae2fd] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#2e5bff] border-t-transparent animate-spin" />
        <p className="text-xs text-[#c4c5d9]">Checking session...</p>
      </div>
    </div>
  );
}

/**
 * Redirect helper that performs client-side <Navigate> for migrated routes
 * and full browser navigation (window.location.replace) for legacy HTML routes.
 */
export default function RouteRedirect({ to, query }) {
  const route = getRouteConfig(to);
  const href = getRouteHref(to, query);
  const isMigrated = Boolean(route && route.migrated);

  useEffect(() => {
    if (!isMigrated) {
      window.location.replace(href);
    }
  }, [isMigrated, href]);

  if (isMigrated) {
    return <Navigate to={href} replace />;
  }

  return <RouteAuthLoading />;
}
