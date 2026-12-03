// Every query here is scoped by req.organization.id, which comes from the user's membership.
const { fn, col, literal, Op } = require('sequelize');
const db = require('../models');
const store = require('../../configStore');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { parseId, pick } = require('../utils/params');
const { audit } = require('../utils/audit');
const { checkRoute } = require('../services/apiSetup');
const { cleanOrigins } = require('../validators/origins');
const { cleanConfig, cleanRules } = require('../validators/policy.config');

const {
  sequelize, Service, ApiRoute, Policy, RoutePolicy, PolicyAccessRule, ConsumerRole,
  ApiConsumer, ApiKey, RequestLog, SecurityEvent, ConfigVersion,
} = db;

const findOwned = async (Model, req, label, options = {}) => {
  const row = await Model.findOne({
    where: { id: parseId(req.params.id), organizationId: req.organization.id }, ...options,
  });
  if (!row) throw new AppError(`${label} not found.`, 404);
  return row;
};

// Runs a config change in one transaction, then tells the gateway to reload this tenant.
const change = async (req, action, targetType, work) => {
  const result = await sequelize.transaction(async (transaction) => {
    const row = await work(transaction);
    await ConfigVersion.publish(req.organization.id, action, req.user.id, { transaction });
    return row;
  });
  store.invalidate(req.organization.slug);
  audit(req, action, targetType, result.id);
  return result;
};

// ---- Overview -------------------------------------------------------------
exports.overview = asyncHandler(async (req, res) => {
  const organizationId = req.organization.id;
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = { organizationId, createdAt: { [Op.gte]: since } };
  const hour = literal('FLOOR(UNIX_TIMESTAMP(`createdAt`) / 3600)');

  const [services, endpoints, policies, keys, unprotected, version, byDecision, latency, hourly, topRoutes] = await Promise.all([
    Service.count({ where: { organizationId, status: 'active' } }),
    ApiRoute.count({ where: { organizationId, status: 'active' } }),
    Policy.count({ where: { organizationId, status: 'active' } }),
    ApiKey.count({ where: { organizationId, revokedAt: null } }),
    ApiRoute.findAll({
      where: { organizationId, status: 'active' }, attributes: ['id'],
      include: [{
        model: RoutePolicy, as: 'routePolicies', required: false,
        include: [{ model: Policy, as: 'policy', attributes: ['status'] }],
      }],
    }).then((rows) => rows.filter((r) => !r.routePolicies.some((rp) => rp.policy.status === 'active')).length),
    ConfigVersion.max('version', { where: { organizationId } }),
    RequestLog.findAll({ where: recent, attributes: ['decision', [fn('COUNT', col('id')), 'n']], group: ['decision'], raw: true }),
    RequestLog.findOne({ where: { ...recent, decision: 'allowed' }, attributes: [[fn('AVG', col('latencyMs')), 'avg']], raw: true }),
    RequestLog.findAll({
      where: recent, raw: true, group: [hour],
      attributes: [
        [hour, 'h'], [fn('COUNT', col('id')), 'total'],
        [literal("SUM(`decision` IN ('denied','rate_limited'))"), 'blocked'],
      ],
    }),
    RequestLog.findAll({
      where: { ...recent, routeId: { [Op.ne]: null } }, raw: true,
      attributes: ['routeId', [fn('COUNT', col('id')), 'n']],
      group: ['routeId'], order: [[literal('n'), 'DESC']], limit: 5,
    }),
  ]);

  const names = new Map((await ApiRoute.findAll({
    where: { organizationId, id: topRoutes.map((r) => r.routeId) }, attributes: ['id', 'method', 'gatewayPath'],
  })).map((r) => [String(r.id), r]));

  const decisions = Object.fromEntries(byDecision.map((d) => [d.decision, Number(d.n)]));
  const buckets = new Map(hourly.map((h) => [Number(h.h), h]));
  const nowHour = Math.floor(Date.now() / 3_600_000);

  res.json({
    services, endpoints, policies, keys, unprotected,
    configVersion: Number(version) || 0,
    requests: {
      total: Object.values(decisions).reduce((a, b) => a + b, 0),
      allowed: decisions.allowed || 0,
      blocked: (decisions.denied || 0) + (decisions.rate_limited || 0),
      errors: decisions.error || 0,
      avgLatencyMs: latency?.avg == null ? null : Math.round(Number(latency.avg)),
    },
    hourly: Array.from({ length: 24 }, (_, i) => {
      const b = buckets.get(nowHour - 23 + i);
      return { time: new Date((nowHour - 23 + i) * 3_600_000), total: Number(b?.total) || 0, blocked: Number(b?.blocked) || 0 };
    }),
    topRoutes: topRoutes.filter((r) => names.has(String(r.routeId))).map((r) => ({
      method: names.get(String(r.routeId)).method, path: names.get(String(r.routeId)).gatewayPath, requests: Number(r.n),
    })),
  });
});

// GET /api/clientadmin/activity
exports.activity = asyncHandler(async (req, res) => {
  const where = { organizationId: req.organization.id };
  const decision = req.query.decision;
  const [events, requests] = await Promise.all([
    SecurityEvent.findAll({ where, order: [['id', 'DESC']], limit: 50 }),
    RequestLog.findAll({
      where: ['allowed', 'denied', 'rate_limited', 'error'].includes(decision) ? { ...where, decision } : where,
      attributes: ['id', 'requestId', 'createdAt', 'method', 'path', 'statusCode', 'decision', 'denyReason', 'latencyMs', 'clientIp'],
      order: [['createdAt', 'DESC'], ['id', 'DESC']], limit: 100,
    }),
  ]);
  res.json({ events, requests });
});

// ---- Settings -----------------------------------------------------------------
exports.getSettings = asyncHandler(async (req, res) => {
  res.json({ allowedOrigins: req.organization.allowedOrigins ?? [] });
});

exports.updateSettings = asyncHandler(async (req, res) => {
  const allowedOrigins = cleanOrigins(req.body?.allowedOrigins);
  await change(req, 'settings.update', 'organization', (transaction) =>
    req.organization.update({ allowedOrigins }, { transaction }));
  res.json({ allowedOrigins });
});

// ---- Services (the customer's backends) -------------------------------------
const SERVICE_FIELDS = ['name', 'baseUrl', 'description', 'timeoutMs', 'status'];

exports.listServices = asyncHandler(async (req, res) => {
  res.json({ services: await Service.findAll({ where: { organizationId: req.organization.id }, order: [['name', 'ASC']] }) });
});

exports.createService = asyncHandler(async (req, res) => {
  const service = await change(req, 'service.create', 'service', (transaction) =>
    Service.create({ ...pick(req.body, SERVICE_FIELDS), organizationId: req.organization.id }, { transaction }));
  res.status(201).json({ service });
});

exports.updateService = asyncHandler(async (req, res) => {
  const row = await findOwned(Service, req, 'Service');
  const service = await change(req, 'service.update', 'service', (transaction) =>
    row.update(pick(req.body, SERVICE_FIELDS), { transaction }));
  res.json({ service });
});

exports.deleteService = asyncHandler(async (req, res) => {
  const row = await findOwned(Service, req, 'Service');
  if (await ApiRoute.count({ where: { serviceId: row.id, organizationId: req.organization.id } })) {
    throw new AppError('Delete the endpoints that use this service first.', 409);
  }
  await change(req, 'service.delete', 'service', async (transaction) => { await row.destroy({ transaction }); return row; });
  res.status(204).end();
});

// ---- Endpoints (routes) -----------------------------------------------------
const ROUTE_FIELDS = ['serviceId', 'method', 'gatewayPath', 'upstreamPath', 'status'];
const WITH_POLICIES = { include: [{ model: RoutePolicy, as: 'routePolicies', attributes: ['policyId'] }] };

const routeJson = (r) => {
  const { routePolicies, ...rest } = r.get({ plain: true });
  return { ...rest, policyIds: (routePolicies || []).map((p) => p.policyId) };
};

const setPolicies = async (route, policyIds, transaction) => {
  if (!Array.isArray(policyIds)) throw new AppError('policyIds must be a list.', 422);
  const ids = [...new Set(policyIds.map((id) => parseId(id, 'policy id')))];
  await RoutePolicy.destroy({ where: { routeId: route.id, organizationId: route.organizationId }, transaction });
  // One by one on purpose: the model hook checks that each policy belongs to this organization
  for (const policyId of ids) {
    await RoutePolicy.create({ routeId: route.id, policyId, organizationId: route.organizationId }, { transaction });
  }
};

exports.listRoutes = asyncHandler(async (req, res) => {
  const routes = await ApiRoute.findAll({
    where: { organizationId: req.organization.id }, ...WITH_POLICIES, order: [['gatewayPath', 'ASC'], ['method', 'ASC']],
  });
  res.json({ routes: routes.map(routeJson) });
});

exports.createRoute = asyncHandler(async (req, res) => {
  const fields = pick(req.body, ROUTE_FIELDS);
  fields.serviceId = parseId(fields.serviceId, 'service');
  const route = await change(req, 'route.create', 'route', async (transaction) => {
    const row = ApiRoute.build({ ...fields, organizationId: req.organization.id });
    await row.validate();
    await checkRoute(row, transaction);
    await row.save({ transaction });
    await setPolicies(row, req.body.policyIds ?? [], transaction);
    return row;
  });
  res.status(201).json({ route: routeJson(await route.reload(WITH_POLICIES)) });
});

exports.updateRoute = asyncHandler(async (req, res) => {
  const row = await findOwned(ApiRoute, req, 'Endpoint');
  const fields = pick(req.body, ROUTE_FIELDS);
  if (fields.serviceId !== undefined) fields.serviceId = parseId(fields.serviceId, 'service');
  await change(req, 'route.update', 'route', async (transaction) => {
    row.set(fields);
    await row.validate();
    await checkRoute(row, transaction);
    await row.save({ transaction });
    if (req.body.policyIds !== undefined) await setPolicies(row, req.body.policyIds, transaction);
    return row;
  });
  res.json({ route: routeJson(await row.reload(WITH_POLICIES)) });
});

exports.deleteRoute = asyncHandler(async (req, res) => {
  const row = await findOwned(ApiRoute, req, 'Endpoint');
  await change(req, 'route.delete', 'route', async (transaction) => { await row.destroy({ transaction }); return row; });
  res.status(204).end();
});

// ---- Policies ---------------------------------------------------------------
const WITH_RULES = {
  include: [
    { model: PolicyAccessRule, as: 'accessRules', include: [{ model: ConsumerRole, as: 'role', attributes: ['name'] }] },
    { model: RoutePolicy, as: 'routePolicies', attributes: ['routeId'] },
  ],
};

const policyJson = (p) => {
  const { accessRules, routePolicies, ...rest } = p.get({ plain: true });
  return {
    ...rest,
    rules: (accessRules || []).map((r) => ({ role: r.role.name, effect: r.effect })),
    endpointCount: (routePolicies || []).length,
  };
};

const setRules = async (policy, rules, transaction) => {
  const { id: policyId, organizationId } = policy;
  await PolicyAccessRule.destroy({ where: { policyId, organizationId }, transaction });
  for (const { role, effect } of rules) {
    const [consumerRole] = await ConsumerRole.findOrCreate({ where: { organizationId, name: role }, transaction });
    await PolicyAccessRule.create({ organizationId, policyId, consumerRoleId: consumerRole.id, effect }, { transaction });
  }
};

exports.listPolicies = asyncHandler(async (req, res) => {
  const policies = await Policy.findAll({ where: { organizationId: req.organization.id }, ...WITH_RULES, order: [['name', 'ASC']] });
  res.json({ policies: policies.map(policyJson) });
});

exports.createPolicy = asyncHandler(async (req, res) => {
  const { name, policyType, configuration, rules } = req.body ?? {};
  const config = cleanConfig(policyType, configuration);
  const roleRules = policyType === 'ACCESS_RULES' ? cleanRules(rules) : null;
  const policy = await change(req, 'policy.create', 'policy', async (transaction) => {
    const row = await Policy.create(
      { name, policyType, configuration: config, organizationId: req.organization.id }, { transaction });
    if (roleRules) await setRules(row, roleRules, transaction);
    return row;
  });
  res.status(201).json({ policy: policyJson(await policy.reload(WITH_RULES)) });
});

exports.updatePolicy = asyncHandler(async (req, res) => {
  const row = await findOwned(Policy, req, 'Policy');
  const fields = pick(req.body, ['name', 'status']);       // the type can't change
  if (req.body?.configuration !== undefined) fields.configuration = cleanConfig(row.policyType, req.body.configuration);
  const roleRules = row.policyType === 'ACCESS_RULES' && req.body?.rules !== undefined ? cleanRules(req.body.rules) : null;
  await change(req, 'policy.update', 'policy', async (transaction) => {
    await row.update(fields, { transaction });
    if (roleRules) await setRules(row, roleRules, transaction);
    return row;
  });
  res.json({ policy: policyJson(await row.reload(WITH_RULES)) });
});

exports.deletePolicy = asyncHandler(async (req, res) => {
  const row = await findOwned(Policy, req, 'Policy');
  // Deleting an attached policy would silently remove protection from live endpoints
  const used = await RoutePolicy.count({ where: { policyId: row.id } });
  if (used) throw new AppError(`This policy protects ${used} endpoint(s). Remove it from them first.`, 409);
  await change(req, 'policy.delete', 'policy', async (transaction) => { await row.destroy({ transaction }); return row; });
  res.status(204).end();
});

// ---- Consumers and API keys (checked live on every request, so no config publish needed) -----
const KEY_FIELDS = ['id', 'keyPrefix', 'expiresAt', 'lastUsedAt', 'revokedAt', 'createdAt'];   // never keyHash

exports.listConsumers = asyncHandler(async (req, res) => {
  const consumers = await ApiConsumer.findAll({
    where: { organizationId: req.organization.id }, order: [['name', 'ASC']],
    include: [{ model: ApiKey, as: 'keys', attributes: KEY_FIELDS }],
  });
  res.json({ consumers });
});

exports.createConsumer = asyncHandler(async (req, res) => {
  const consumer = await ApiConsumer.create({ ...pick(req.body, ['name', 'description']), organizationId: req.organization.id });
  audit(req, 'consumer.create', 'consumer', consumer.id);
  res.status(201).json({ consumer });
});

exports.updateConsumer = asyncHandler(async (req, res) => {
  const consumer = await findOwned(ApiConsumer, req, 'Consumer');
  const changes = pick(req.body, ['name', 'description', 'status']);
  await consumer.update(changes);
  audit(req, 'consumer.update', 'consumer', consumer.id, { meta: changes });
  res.json({ consumer });
});

// The full key is returned once and never stored
exports.createKey = asyncHandler(async (req, res) => {
  const consumer = await findOwned(ApiConsumer, req, 'Consumer');
  const days = req.body?.expiresInDays;
  if (days != null && !(Number.isInteger(days) && days >= 1 && days <= 3650)) throw new AppError('Expiry must be 1 to 3650 days.', 422);
  const { record, plainKey } = await ApiKey.generate({
    organizationId: req.organization.id, consumerId: consumer.id, createdBy: req.user.id,
    expiresAt: days ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null,
  });
  audit(req, 'api_key.create', 'api_key', record.id);
  res.status(201).json({ plainKey });
});

exports.revokeKey = asyncHandler(async (req, res) => {
  const key = await findOwned(ApiKey, req, 'API key');
  if (!key.revokedAt) await key.update({ revokedAt: new Date() });
  audit(req, 'api_key.revoke', 'api_key', key.id);
  res.status(204).end();
});
