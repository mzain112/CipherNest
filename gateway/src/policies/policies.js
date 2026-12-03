// The six policy types, run in a fixed order with cheap checks first


// gateway/policies.js
// Cheap checks first, expensive ones last, so attackers cannot make you do heavy work.
const ipaddr = require('ipaddr.js');
const db = require('../models');
const GatewayError = require('../../GatewayError');
const limiter = require('../../rateLimiter');
const { safeFetch } = require('../../safeAgent');


const PIPELINE_ORDER = ['HTTPS_ONLY', 'IP_ALLOWLIST', 'API_KEY', 'RATE_LIMIT', 'JWT_AUTH', 'ACCESS_RULES'];


// ---- HTTPS_ONLY -----------------------------------------------------------
function httpsOnly(req) {
  const proto = req.secure ? 'https' : (req.headers['x-forwarded-proto'] || 'http');
  if (proto !== 'https') throw new GatewayError(426, 'https_required', 'HTTPS is required.');
}

// ---- IP_ALLOWLIST ---------------------------------------------------------
function ipAllowlist(ctx, cfg) {
  let addr;
  try {
    addr = ipaddr.process(ctx.ip);   // converts ::ffff:1.2.3.4 to IPv4
  } catch { throw new GatewayError(403, 'ip_blocked', 'Forbidden.'); }

  const ok = cfg.cidrs.some((c) => {
    try {
      const [range, bits] = c.includes('/') ? c.split('/') : [c, addr.kind() === 'ipv4' ? 32 : 128];
      const parsed = ipaddr.parse(range);
      return parsed.kind() === addr.kind() && addr.match(parsed, Number(bits));
    } catch { return false; }
  });
  if (!ok) throw new GatewayError(403, 'ip_blocked', 'Forbidden.', { event: { type: 'ip_blocked', severity: 'low' } });
}

// ---- API_KEY --------------------------------------------------------------
async function apiKey(req, ctx) {
  const plain = req.headers['x-api-key'];
  const key = plain ? await db.ApiKey.findActiveByPlainKey(plain) : null;

  // Same message and reason for "missing", "wrong" and "other tenant's key": no information leak.
  if (!key || String(key.organizationId) !== ctx.org.orgId) {
    throw new GatewayError(401, 'invalid_key', 'Invalid or missing API key.', { event: { type: 'invalid_key', severity: 'low' } });
  }
  ctx.apiKey = { id: String(key.id), consumerId: String(key.consumerId) };

  // throttle lastUsedAt writes to once a minute per key
  if (!key.lastUsedAt || Date.now() - key.lastUsedAt.getTime() > 60_000) {
    key.update({ lastUsedAt: new Date() }).catch(() => {});
  }
}

// ---- RATE_LIMIT -----------------------------------------------------------
function rateLimit(ctx, policy) {
  const { limit, windowSeconds, keyBy = 'api_key' } = policy.config;
  const subject = keyBy === 'ip' ? ctx.ip : (ctx.apiKey?.id ? `k${ctx.apiKey.id}` : ctx.ip);
  const r = limiter.hit(`${ctx.org.orgId}:${policy.id}:${subject}`, limit, windowSeconds);
  ctx.rateHeaders = { 'X-RateLimit-Limit': limit, 'X-RateLimit-Remaining': r.remaining };
  if (!r.allowed) {
    throw new GatewayError(429, 'rate_limited', 'Too many requests.', { headers: { 'Retry-After': r.retryAfter } });
  }
}

// ---- JWT_AUTH -------------------------------------------------------------
let josePromise;
const jwksCache = new Map();
const loadJose = () => (josePromise ||= import('jose'));   // jose is ESM-friendly, so load it dynamically

async function jwtAuth(req, ctx, cfg) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) throw new GatewayError(401, 'jwt_missing', 'Authentication required.');
  const { jwtVerify, createRemoteJWKSet, customFetch } = await loadJose();

  if (!jwksCache.has(cfg.jwksUrl)) jwksCache.set(cfg.jwksUrl, createRemoteJWKSet(new URL(cfg.jwksUrl), { [customFetch]: safeFetch }));
  try {
    const { payload } = await jwtVerify(header.slice(7), jwksCache.get(cfg.jwksUrl), {
      issuer: cfg.issuer,
      audience: cfg.audience,
      algorithms: [cfg.algorithm || 'RS256'],   // pinned: blocks "none" and HS/RS confusion
    });
    ctx.jwt = payload;
    ctx.role = payload[cfg.roleClaim || 'role'];
  } catch (e) {
    throw new GatewayError(401, `jwt_${e.code || 'invalid'}`, 'Invalid or expired token.');
  }
}

// ---- ACCESS_RULES  (default deny, explicit DENY beats ALLOW) ----------------
function accessRules(ctx, policy) {
  const role = Array.isArray(ctx.role) ? ctx.role : [ctx.role];
  const applicable = policy.rules.filter(
    (r) => role.includes(r.role) && (r.routeId === null || r.routeId === ctx.route.id)
  );
  if (applicable.some((r) => r.effect === 'DENY')) throw new GatewayError(403, 'rule_denied', 'Forbidden.');
  if (!applicable.some((r) => r.effect === 'ALLOW')) throw new GatewayError(403, 'no_matching_allow', 'Forbidden.');
}

// ---- runner ---------------------------------------------------------------
async function runPolicies(req, ctx) {
  const ordered = [...ctx.route.policies].sort(
    (a, b) => PIPELINE_ORDER.indexOf(a.type) - PIPELINE_ORDER.indexOf(b.type) || a.order - b.order
  );
  for (const p of ordered) {
    switch (p.type) {
      case 'HTTPS_ONLY': httpsOnly(req); break;
      case 'IP_ALLOWLIST': ipAllowlist(ctx, p.config); break;
      case 'API_KEY': await apiKey(req, ctx); break;
      case 'RATE_LIMIT': rateLimit(ctx, p); break;
      case 'JWT_AUTH': await jwtAuth(req, ctx, p.config); break;
      case 'ACCESS_RULES': accessRules(ctx, p); break;
      default: throw new GatewayError(500, 'unknown_policy', 'Gateway error.');   // fail closed
    }
  }
}

module.exports = { runPolicies };
