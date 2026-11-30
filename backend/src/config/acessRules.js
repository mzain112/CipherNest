// config/accessRules.js
const { ROLES } = require('./roles');

exports.PUBLIC_ROUTES = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/refresh',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/health',
];

// Always allowed for the role, not editable via API
exports.BASE_PREFIXES = {
  [ROLES.CLIENT_ADMIN]: ['/api/clientadmin', '/api/home', '/api/auth/logout', '/api/auth/me'],
  [ROLES.USER]:         ['/api/home', '/api/auth/logout', '/api/auth/me'],
};

// Super admin can NEVER grant these to roles 2 or 3
exports.FORBIDDEN_TO_GRANT = ['/api/superadmin', '/api/admin'];