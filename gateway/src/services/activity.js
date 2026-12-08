// Latest gateway traffic, for the Activity page of both dashboards.
const { SecurityEvent, RequestLog, Organization, ApiRoute, ApiConsumer } = require('../models');

const DECISIONS = ['allowed', 'denied', 'rate_limited', 'error'];

// `where` is the tenant scope: { organizationId } for a client admin, {} for the super admin (all companies).
exports.latestActivity = async (where, decision) => {
  const company = { model: Organization, as: 'organization', attributes: ['name', 'slug'], required: false };
  const [events, requests] = await Promise.all([
    SecurityEvent.findAll({ where, include: [company], order: [['id', 'DESC']], limit: 50 }),
    RequestLog.findAll({
      where: DECISIONS.includes(decision) ? { ...where, decision } : where,
      attributes: [
        'id', 'requestId', 'createdAt', 'organizationId', 'consumerId', 'method', 'path', 'statusCode',
        'decision', 'denyReason', 'latencyMs', 'clientIp',
        // Can reveal gateway internals (SQL, hosts), so a client admin never gets it
        ...(where.organizationId ? [] : ['errorDetail']),
      ],
      // Logs outlive what they point to, so any of these can be null
      include: [
        company,
        { model: ApiRoute, as: 'route', attributes: ['gatewayPath'], required: false },
        { model: ApiConsumer, as: 'consumer', attributes: ['name'], required: false },
      ],
      // Each order follows an index: (organizationId, createdAt) for one company, the primary key for all
      order: where.organizationId ? [['createdAt', 'DESC'], ['id', 'DESC']] : [['id', 'DESC']],
      limit: 100,
    }),
  ]);
  return { events, requests };
};
