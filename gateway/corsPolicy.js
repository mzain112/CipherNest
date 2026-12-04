// CORS for customer traffic. Each company lists the websites that may call its API from a browser.
// This controls what BROWSERS allow. It is not authentication: apps and scripts ignore it,
// so endpoints still need API key / JWT policies.
const GatewayError = require('./GatewayError');

const METHODS = 'GET, POST, PUT, PATCH, DELETE';
const EXPOSED = ['X-Request-Id', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'Retry-After'];

// Adds the CORS headers for an allowed website. Returns true when the request was a preflight and is fully answered.
function handleCors(req, res, org) {
  const { origin } = req.headers;
  if (!origin) return false;

  res.vary('Origin');
  const allowed = org.allowedOrigins.has(origin);
  if (allowed) {
    res.set('Access-Control-Allow-Origin', origin);
    res.set('Access-Control-Allow-Credentials', 'true');
    res.set('Access-Control-Expose-Headers', EXPOSED.join(', '));
  }

  // Browsers send no API key or token with a preflight, so it is answered before any policy runs.
  // The real request that follows goes through every check.
  if (req.method !== 'OPTIONS' || !req.headers['access-control-request-method']) return false;
  if (!allowed) throw new GatewayError(403, 'cors_origin', 'Origin not allowed.');

  
  res.vary('Access-Control-Request-Headers');
  res.set('Access-Control-Allow-Methods', METHODS);
  const headers = req.headers['access-control-request-headers'];
  if (headers) res.set('Access-Control-Allow-Headers', headers);
  res.set('Access-Control-Max-Age', '600');
  res.status(204).end();
  return true;
}

// The company's gateway settings decide, so CORS headers from its backend are replaced by ours.
function cleanUpstreamCors(proxyRes, res) {
  const h = proxyRes.headers;
  const exposed = h['access-control-expose-headers'];
  for (const name of Object.keys(h)) if (name.startsWith('access-control-')) delete h[name];

  if (exposed && res.getHeader('Access-Control-Allow-Origin')) {
    h['access-control-expose-headers'] = `${EXPOSED.join(', ')}, ${exposed}`;
  }
  // The proxy copies upstream headers over ours; keep "Vary: Origin" so caches never mix websites
  if (h.vary && res.getHeader('Vary')) h.vary = `${res.getHeader('Vary')}, ${h.vary}`;
}

module.exports = { handleCors, cleanUpstreamCors };
