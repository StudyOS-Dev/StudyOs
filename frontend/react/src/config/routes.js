/**
 * Strangler-pattern route registry separating migrated React SPA routes
 * from legacy Express-served HTML pages.
 * Flip `migrated: true` per route as each page completes migration.
 */
export const APP_ROUTES = {
  landing: { path: '/', legacy: '/index.html', migrated: false },
  login: { path: '/login', legacy: '/login.html', migrated: true },
  signup: { path: '/signup', legacy: '/signup.html', migrated: true },
  verifyEmail: { path: '/verify-email', legacy: '/verify-email.html', migrated: true },
  forgotPassword: { path: '/forgot-password', legacy: '/forgot-password.html', migrated: true },
  resetPassword: { path: '/reset-password', legacy: '/reset-password.html', migrated: true },
  dashboard: { path: '/dashboard', legacy: '/dashboard.html', migrated: true },
  library: { path: '/library', legacy: '/library.html', migrated: true },
  folder: { path: '/folder', legacy: '/folder.html', migrated: true },
  folderNotes: { path: '/folder-notes', legacy: '/folder-notes.html', migrated: true },
  folderResources: { path: '/folder-resources', legacy: '/folder-resources.html', migrated: true },
  folderFlashcards: { path: '/folder-flashcards', legacy: '/folder-flashcards.html', migrated: true },
  notes: { path: '/notes', legacy: '/notes.html', migrated: true },
  flashcards: { path: '/flashcards', legacy: '/flashcards.html', migrated: true },
};

/**
 * Resolve the route entry by logical name.
 * @param {string} name
 */
export function getRouteConfig(name) {
  return APP_ROUTES[name] || null;
}

/**
 * Build a URL string for a named route with properly encoded query parameters.
 * Returns the SPA path when migrated, or the legacy `.html` URL otherwise.
 *
 * @param {string} name
 * @param {Record<string, string | number | boolean | null | undefined>} [query]
 * @returns {string}
 */
export function getRouteHref(name, query = {}) {
  const route = APP_ROUTES[name];
  if (!route) {
    return typeof name === 'string' && name.startsWith('/') ? name : '/';
  }

  const base = route.migrated ? route.path : route.legacy;
  if (!query || typeof query !== 'object') {
    return base;
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }

  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}
