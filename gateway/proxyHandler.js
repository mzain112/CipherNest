

// gateway/proxyHandler.js
const crypto = require('crypto');
const httpProxy = require('http-proxy');

const store = require('./configStore');
const { matchRoute, buildUpstreamPath } = require('./routeMatcher');
const { runPolicies } = require('./src/policies/policies');
const { upstreamAgent } = require('./safeAgent');
const { logReceived, logRequest } = require('./requestLogger');
const { handleCors, cleanUpstreamCors } = require('./corsPolicy');
const GatewayError = require('./GatewayError');



const proxy = httpProxy.createProxyServer({
  changeOrigin: true,     // Host header becomes the backend's host
  ignorePath: true,       // we build the full upstream URL ourselves
  secure: true,           // verify upstream TLS certificates
  agent: upstreamAgent,   // SSRF-safe DNS lookup
  xfwd: false,            // we set X-Forwarded-* ourselves (trusted IP only)
});


proxy.on('proxyReq', (proxyReq, req) => {
  proxyReq.removeHeader('x-api-key');   // gateway credential, never leaks upstream
});

proxy.on('proxyRes', (proxyRes, req, res) => {
  req.ctx.upstreamStatus = proxyRes.statusCode;
  if (proxyRes.statusCode >= 500) {
    req.ctx.errorDetail = `Backend answered ${proxyRes.statusCode} ${proxyRes.statusMessage || ''}`.trim();
  }
  delete proxyRes.headers['x-powered-by'];
  delete proxyRes.headers.server;
  cleanUpstreamCors(proxyRes, res);
});

proxy.on('error', (err, req, res) => {
  req.ctx.errorDetail = describeError(err);
  if (!res || res.headersSent || !res.writeHead) { try { res.destroy(); } catch {} return; }
  const timeout = /timeout|ETIMEDOUT|ESOCKETTIMEDOUT/i.test(err.message) || err.code === 'ECONNRESET';
  const status = timeout ? 504 : 502;
  req.ctx.deny = { reason: `upstream_${err.code || 'error'}` };
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: timeout ? 'Upstream timed out.' : 'Bad gateway.', requestId: req.ctx.requestId }));
});

// For our own logs only, never sent to the caller. Some network errors have a code but no message.
function describeError(err) {
  const text = [err?.name !== 'Error' && err?.name, err?.code, err?.message].filter(Boolean).join(': ');
  return text || String(err);
}

function sendError(res, ctx, status, message, headers = {}) {
  if (res.headersSent) return;
  res.status(status).set(headers).json({ error: message, requestId: ctx.requestId });
}

function looksMalicious(pathname) {
  return /\.\.|\/\/|\\|%2e|%2f|%5c|%00/i.test(pathname);
}

module.exports = async function gatewayHandler(req, res) {
  const ctx = {
    requestId: crypto.randomUUID(),
    startedAt: Date.now(),
    ip: req.ip,                         // trustworthy only with the right `trust proxy` setting
  };
  req.ctx = ctx;
  res.setHeader('X-Request-Id', ctx.requestId);
  logReceived(req, ctx);
  // 'close' rather than 'finish': it also fires when the caller or the backend drops the connection
  res.on('close', () => { if (!ctx.skipLog) logRequest(req, res, ctx); });

  try {
    const [pathname, query] = req.url.split('?');
    if (looksMalicious(pathname)) throw new GatewayError(400, 'bad_path', 'Bad request.');

    // 1. Tenant comes from the URL slug (never from a header the caller controls)
    const segments = pathname.split('/');            // ['', 'abc-banking', 'accounts', '42']
    const slug = (segments[1] || '').toLowerCase();
    const restPath = '/' + segments.slice(2).join('/');

    const org = slug ? await store.get(slug) : null;
    if (!org || org.status !== 'active') throw new GatewayError(404, 'unknown_tenant', 'Not found.');
    ctx.org = org;

    // CORS comes first, so a website can also read our 401/403/429 answers
    if (handleCors(req, res, org)) {
      ctx.skipLog = true;     // an approved preflight is browser overhead, not an API request
      return;
    }

    // 2. Find the route (method + path). Unregistered routes are blocked.
    let route = null, params = null;
    for (const r of org.routesByMethod[req.method] || []) {
      params = matchRoute(r, restPath);
      if (params) { route = r; break; }
    }
    if (!route) throw new GatewayError(404, 'no_route', 'Not found.');
    ctx.route = route;

    // 3. Reject path params that try to escape their segment
    for (const v of Object.values(params)) {
      let d; try { d = decodeURIComponent(v); } catch { throw new GatewayError(400, 'bad_param', 'Bad request.'); }
      if (d === '.' || d === '..' || d.includes('/') || d.includes('\\')) throw new GatewayError(400, 'bad_param', 'Bad request.');
    }

    // 4. Policies (api key, rate limit, jwt, access rules ...)
    await runPolicies(req, ctx);
    if (ctx.rateHeaders) res.set(ctx.rateHeaders);

    // 5. Build upstream URL: baseUrl + upstreamPath (+ original query string)
    const target = route.service.baseUrl + buildUpstreamPath(route.upstreamPath, params) + (query ? `?${query}` : '');

    // 6. Sanitize headers, then forward
    for (const h of Object.keys(req.headers)) if (h.startsWith('x-ciphernest-')) delete req.headers[h];
    req.headers['x-request-id'] = ctx.requestId;
    req.headers['x-forwarded-for'] = ctx.ip;                       // replace, never trust the caller's value
    req.headers['x-forwarded-host'] = req.headers.host;
    req.headers['x-forwarded-proto'] = req.secure ? 'https' : (req.headers['x-forwarded-proto'] || 'http');
    if (ctx.apiKey) req.headers['x-ciphernest-consumer-id'] = ctx.apiKey.consumerId;
    if (ctx.role) req.headers['x-ciphernest-role'] = String(ctx.role);

    proxy.web(req, res, { target, proxyTimeout: route.service.timeoutMs, timeout: route.service.timeoutMs });
  } catch (err) {
    if (err instanceof GatewayError) {
      ctx.deny = { reason: err.reason, event: err.extra.event };
      return sendError(res, ctx, err.status, err.publicMessage, err.extra.headers);
    }
    console.error('[gateway]', ctx.requestId, err);
    ctx.deny = { reason: 'internal_error' };
    ctx.errorDetail = describeError(err);
    return sendError(res, ctx, 500, 'Internal gateway error.');
  }
};
