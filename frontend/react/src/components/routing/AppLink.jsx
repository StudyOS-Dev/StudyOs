import { Link } from 'react-router-dom';
import { getRouteConfig, getRouteHref } from '../../config/routes';

/**
 * Strangler-aware link: uses React Router <Link> for migrated pages
 * and a standard full-page <a href> for legacy HTML pages.
 */
export default function AppLink({ to, query, children, ...rest }) {
  const route = getRouteConfig(to);
  const href = getRouteHref(to, query);

  if (route && route.migrated) {
    return (
      <Link to={href} {...rest}>
        {children}
      </Link>
    );
  }

  return (
    <a href={href} {...rest}>
      {children}
    </a>
  );
}
