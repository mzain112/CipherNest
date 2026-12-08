// Writes logs without blocking the request

// gateway/requestLogger.js  (never awaited on the request path; never logs bodies or secrets)
const db = require('./src/models');

// Query strings are left out everywhere: they can hold tokens and personal data.
const pathOf = (req) => req.url.split('?')[0];

// Terminal line as soon as a request arrives, so it is visible even while the backend is still working
function logReceived(req, ctx) {
  console.log(`[request] ${new Date(ctx.startedAt).toISOString()} received ${req.method} ${pathOf(req)} ip=${ctx.ip} id=${ctx.requestId}`);
}

// Called once the response is over, whether it was fully sent or the connection broke
function logRequest(req, res, ctx) {
  const broken = !res.writableFinished;
  if (broken) ctx.deny ??= { reason: 'connection_closed' };
  const statusCode = broken ? 499 : res.statusCode;   // 499: closed before the full response was sent
  const latencyMs = Date.now() - ctx.startedAt;

  const decision =
    broken ? 'error'
    : statusCode === 429 ? 'rate_limited'
    : statusCode >= 500 ? 'error'
    : ctx.deny ? 'denied'
    : 'allowed';

  console.log(
    `[request] ${new Date().toISOString()} ${decision} ${statusCode} ${req.method} ${pathOf(req)}`
    + ` company=${ctx.org?.slug ?? '-'} endpoint=${ctx.route?.gatewayPath ?? '-'} consumer=${ctx.apiKey?.consumerId ?? '-'}`
    + `${ctx.deny ? ` reason=${ctx.deny.reason}` : ''}${ctx.errorDetail ? ` error=${JSON.stringify(ctx.errorDetail)}` : ''} ${latencyMs}ms id=${ctx.requestId}`,
  );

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
      path: pathOf(req).slice(0, 500),
      statusCode,
      decision,
      denyReason: ctx.deny?.reason?.slice(0, 60) || null,
      errorDetail: ctx.errorDetail?.slice(0, 500) || null,
      latencyMs,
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
        details: { requestId: ctx.requestId, path: pathOf(req).slice(0, 200) },
      }).catch((e) => console.error('[security_event]', e.message));
    }
  }
}

module.exports = { logReceived, logRequest };
