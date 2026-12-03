// Writes logs without blocking the request

// gateway/requestLogger.js  (never awaited on the request path; never logs bodies or secrets)
const db = require('./src/models');

function logRequest(req, res, ctx) {
  const decision =
    res.statusCode === 429 ? 'rate_limited'
    : res.statusCode >= 500 ? 'error'
    : ctx.deny ? 'denied'
    : 'allowed';

  if (typeof db.RequestLog?.create !== 'function') {
    console.error('[request_log] RequestLog model is unavailable; skipping request log.');
  } else {
    db.RequestLog.create({
      requestId: ctx.requestId,
      organizationId: ctx.org?.orgId || null,
      routeId: ctx.route?.id || null,
      consumerId: ctx.apiKey?.consumerId || null,
      apiKeyId: ctx.apiKey?.id || null,
      method: req.method,
      path: (req.url.split('?')[0] || '').slice(0, 500),
      statusCode: res.statusCode,
      decision,
      denyReason: ctx.deny?.reason?.slice(0, 60) || null,
      latencyMs: Date.now() - ctx.startedAt,
      upstreamStatus: ctx.upstreamStatus || null,
      clientIp: ctx.ip,
    }).catch((e) => console.error('[request_log]', e.message));
  }

  if (ctx.deny?.event) {
    if (typeof db.SecurityEvent?.create !== 'function') {
      console.error('[security_event] SecurityEvent model is unavailable; skipping event log.');
    } else {
      db.SecurityEvent.create({
        organizationId: ctx.org?.orgId || null,
        eventType: ctx.deny.event.type,
        severity: ctx.deny.event.severity,
        ip: ctx.ip,
        details: { requestId: ctx.requestId, path: req.url.split('?')[0].slice(0, 200) },
      }).catch((e) => console.error('[security_event]', e.message));
    }
  }
}

module.exports = { logRequest };
