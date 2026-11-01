/**
 * StudyOS - Reusable API Authentication Middleware
 *
 * Enforces server-side authentication for JSON API routes.
 * Unlike page-guard middleware that returns 302 HTML redirects,
 * this middleware returns a predictable HTTP 401 JSON error response.
 */

function requireApiAuth(req, res, next) {
  if (req.session && req.session.user && req.session.user.id) {
    return next();
  }
  return res.status(401).json({ message: "Authentication required." });
}

module.exports = {
  requireApiAuth
};

