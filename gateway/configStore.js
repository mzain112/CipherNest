// gateway/configStore.js
// Loads each tenant's routes + policies into memory so a request needs ZERO DB reads for config.
// Reloads when the control plane writes a new row in config_versions.


const { fn, col } = require('sequelize');
const db = require('./src/models');
const { compileRoute, sortRoutes } = require('./routeMatcher');

const bySlug = new Map();       // slug  -> entry
const missing = new Map();      // slug  -> expiresAt  (negative cache, stops DB hammering)
const seenVersion = new Map();  // orgId -> last version loaded
const MISSING_TTL_MS = 30_000;

async function buildEntry(where) {
  const org = await db.Organization.findOne({ where, attributes: ['id', 'slug', 'status', 'allowedOrigins'] });
  if (!org) return null;

  const routes = await db.ApiRoute.findAll({
    where: { organizationId: org.id, status: 'active' },
    include: [
      { model: db.Service, as: 'service', where: { status: 'active' }, required: true,
        attributes: ['id', 'baseUrl', 'timeoutMs'] },
      { model: db.RoutePolicy, as: 'routePolicies', required: false,
        include: [{ model: db.Policy, as: 'policy', where: { status: 'active' }, required: true }] },
    ],
  });

  const rules = await db.PolicyAccessRule.findAll({
    where: { organizationId: org.id },
    include: [{ model: db.ConsumerRole, as: 'role', attributes: ['name'] }],
  });
  const rulesByPolicy = new Map();
  for (const r of rules) {
    if (!rulesByPolicy.has(String(r.policyId))) rulesByPolicy.set(String(r.policyId), []);
    rulesByPolicy.get(String(r.policyId)).push({ role: r.role.name, routeId: r.routeId && String(r.routeId), effect: r.effect });
  }

  const compiled = routes.map((r) => ({
    id: String(r.id),
    method: r.method,
    gatewayPath: r.gatewayPath,
    upstreamPath: r.upstreamPath,
    ...compileRoute(r.gatewayPath),
    service: { baseUrl: r.service.baseUrl, timeoutMs: r.service.timeoutMs },
    policies: r.routePolicies
      .map((rp) => ({
        id: String(rp.policy.id),
        type: rp.policy.policyType,
        config: rp.policy.configuration || {},
        order: rp.executionOrder,
        rules: rulesByPolicy.get(String(rp.policy.id)) || [],
      })),
  }));

  const byMethod = {};
  for (const r of sortRoutes(compiled)) (byMethod[r.method] ||= []).push(r);

  const version = (await db.ConfigVersion.max('version', { where: { organizationId: org.id } })) || 0;
  seenVersion.set(String(org.id), Number(version));

  return {
    orgId: String(org.id), slug: org.slug, status: org.status,
    allowedOrigins: new Set(org.allowedOrigins || []),
    routesByMethod: byMethod,
  };
}

async function get(slug) {
  const hit = bySlug.get(slug);
  if (hit) return hit;
  if ((missing.get(slug) || 0) > Date.now()) return null;

  const entry = await buildEntry({ slug });
  if (!entry) { missing.set(slug, Date.now() + MISSING_TTL_MS); return null; }
  bySlug.set(slug, entry);
  return entry;
}

// Poll config_versions; reload only tenants whose version moved.
async function pollChanges() {
  const rows = await db.ConfigVersion.findAll({
    attributes: ['organizationId', [fn('MAX', col('version')), 'v']], group: ['organizationId'], raw: true,
  });
  for (const row of rows) {
    const orgId = String(row.organizationId);
    if (seenVersion.get(orgId) === Number(row.v)) continue;
    const cachedSlug = [...bySlug.values()].find((e) => e.orgId === orgId)?.slug;
    if (!cachedSlug) { seenVersion.set(orgId, Number(row.v)); continue; }   // not in use, nothing to refresh
    const entry = await buildEntry({ id: orgId });
    if (entry) bySlug.set(entry.slug, entry); else bySlug.delete(cachedSlug);
  }

  // Every organization has at least one version row, so a cached one without any was deleted
  const alive = new Set(rows.map((row) => String(row.organizationId)));
  for (const [slug, entry] of bySlug) if (!alive.has(entry.orgId)) bySlug.delete(slug);
}

function startPolling(intervalMs = 5000) {
  if (typeof db.ConfigVersion?.findAll !== 'function') {
    console.warn('[config poll] ConfigVersion model is unavailable; polling is disabled.');
    return;
  }

  const t = setInterval(() => pollChanges().catch((e) => console.error('[config poll]', e.message)), intervalMs);
  t.unref();
}

// Called by the admin API after a change, so this instance reloads on the next request.
// Other gateway instances pick the change up through config_versions polling.
function invalidate(slug) {
  bySlug.delete(slug);
  missing.delete(slug);
}

module.exports = { get, startPolling, invalidate };
