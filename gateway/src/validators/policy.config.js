// Keeps only the known settings of each policy type and checks them.
// Tenants configure parameters; they can never store arbitrary settings or code.
const ipaddr = require('ipaddr.js');
const AppError = require('../utils/AppError');
const { isBlockedHost } = require('../../safeAgent');

const fail = (message) => { throw new AppError(message, 422); };

const intBetween = (value, min, max, label) =>
  Number.isInteger(value) && value >= min && value <= max ? value : fail(`${label} must be a whole number from ${min} to ${max}.`);

const isCidr = (c) =>
  typeof c === 'string' && (c.includes('/') ? ipaddr.isValidCIDR(c) : ipaddr.isValid(c));

const httpsUrl = (value, label) => {
  let u;
  try { u = new URL(value); } catch { return fail(`${label} must be a valid URL.`); }
  if (u.protocol !== 'https:' || isBlockedHost(u.hostname)) fail(`${label} must be a public https URL.`);
  return u.href;
};

const text = (value, label) =>
  typeof value === 'string' && value.trim() && value.length <= 300 ? value.trim() : fail(`${label} is required.`);

const CLEANERS = {
  API_KEY: () => ({}),
  HTTPS_ONLY: () => ({}),
  ACCESS_RULES: () => ({}),          // its rules live in policy_access_rules
  RATE_LIMIT: (c) => ({
    limit: intBetween(c.limit, 1, 1_000_000, 'Limit'),
    windowSeconds: intBetween(c.windowSeconds, 1, 86_400, 'Time window'),
    keyBy: ['api_key', 'ip'].includes(c.keyBy) ? c.keyBy : 'api_key',
  }),
  IP_ALLOWLIST: (c) => {
    const cidrs = Array.isArray(c.cidrs) ? [...new Set(c.cidrs)] : [];
    if (!cidrs.length || cidrs.length > 200) fail('Add between 1 and 200 IP addresses.');
    const bad = cidrs.find((x) => !isCidr(x));
    if (bad !== undefined) fail(`"${String(bad).slice(0, 60)}" is not a valid IP address or range.`);
    return { cidrs };
  },
  JWT_AUTH: (c) => ({
    jwksUrl: httpsUrl(c.jwksUrl, 'JWKS URL'),
    issuer: text(c.issuer, 'Issuer'),
    audience: text(c.audience, 'Audience'),
    algorithm: c.algorithm || 'RS256',   // allowed values are enforced by the Policy model
    roleClaim: c.roleClaim ? text(c.roleClaim, 'Role claim') : 'role',
  }),
};

exports.cleanConfig = (type, config) => {
  if (!Object.hasOwn(CLEANERS, type)) fail('Unknown policy type.');
  return CLEANERS[type](config && typeof config === 'object' ? config : {});
};

// [{ role: 'manager', effect: 'ALLOW' }]
exports.cleanRules = (rules) => {
  if (!Array.isArray(rules) || !rules.length || rules.length > 50) fail('Add between 1 and 50 role rules.');
  const clean = rules.map((r) => ({
    role: typeof r?.role === 'string' && r.role.trim() && r.role.trim().length <= 80 ? r.role.trim() : fail('Every rule needs a role name.'),
    effect: ['ALLOW', 'DENY'].includes(r.effect) ? r.effect : fail('Rule effect must be ALLOW or DENY.'),
  }));
  if (new Set(clean.map((r) => r.role.toLowerCase())).size !== clean.length) fail('Each role can appear only once.');
  return clean;
};
