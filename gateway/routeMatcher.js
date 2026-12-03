

// gateway/routeMatcher.js
// Turns "/accounts/:id" into a regex and fills upstream templates.
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function compileRoute(gatewayPath) {
  const keys = [];
  const pattern = gatewayPath
    .split('/')
    .map((seg) => {
      if (seg.startsWith(':')) { keys.push(seg.slice(1)); return '([^/]+)'; }
      return escapeRe(seg);
    })
    .join('/');
  return { regex: new RegExp(`^${pattern}/?$`), keys, paramCount: keys.length };
}

function matchRoute(route, path) {
  const m = route.regex.exec(path);
  if (!m) return null;
  const params = {};
  route.keys.forEach((k, i) => { params[k] = m[i + 1]; });
  return params;
}

function buildUpstreamPath(template, params) {
  return template.replace(/:([A-Za-z0-9_]+)/g, (_, k) => params[k] ?? '');
}

// Static routes must win over parameter routes: /accounts/me before /accounts/:id
function sortRoutes(routes) {
  return routes.sort((a, b) => a.paramCount - b.paramCount || b.gatewayPath.length - a.gatewayPath.length);
}

module.exports = { compileRoute, matchRoute, buildUpstreamPath, sortRoutes };
