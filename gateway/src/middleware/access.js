
// middleware/access.js (replace enforceAccess; protect stays as before)
const { getRules } = require('../services/accessCache');
const { BASE_PREFIXES, PUBLIC_ROUTES } = require('../config/accessRules');

exports.enforceAccess = asyncHandler(async (req, res, next) => {
  const path = normalize(req.path);
  if (PUBLIC_ROUTES.includes(path)) return next();

  const { role } = req.user;
  if (role === ROLES.SUPER_ADMIN) return next();

  // 1. baseline (any method)
  const base = BASE_PREFIXES[role] || [];
  if (base.some((p) => matchesPrefix(path, p))) return next();

  // 2. super-admin-defined extras (optionally limited by HTTP method)
  const extras = await getRules(role);
  const ok = extras.some(
    (r) => matchesPrefix(path, r.prefix) &&
           (r.methods === '*' || r.methods.includes(req.method))
  );
  if (ok) return next();

  throw new AppError('You do not have permission to access this resource.', 403);
});