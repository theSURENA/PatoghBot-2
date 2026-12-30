// Public resources are explicit paths, not a catch-all SPA fallback.
// Existing widget, auth, OBS, admin and API routes are not candidates.
function isPublicResourcePath(path) {
  return /^\/(?:calendar|blog(?:\/[1-9][0-9]{0,14})?)\/?$/.test(String(path || ''));
}
module.exports = { isPublicResourcePath };
