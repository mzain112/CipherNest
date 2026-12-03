const { AuditLog } = require('../models');

// Records who changed what. Never blocks or fails the request. Never pass secrets in `meta`.
exports.audit = (req, action, targetType, targetId, { organizationId = null, meta = null } = {}) =>
  AuditLog.create({
    organizationId: organizationId ?? req.organization?.id ?? null,
    actorId: req.user?.id ?? null,
    action, targetType,
    targetId: targetId == null ? null : String(targetId),
    status: 'success',
    ip: req.ip,
    meta,
  }).catch((e) => console.error('[audit]', e.message));
