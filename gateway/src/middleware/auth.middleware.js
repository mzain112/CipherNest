const { User, OrganizationMember, Organization } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/tokens');

// Requires "Authorization: Bearer <accessToken>"
exports.protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) throw new AppError('You are not logged in.', 401);

  let payload;
  try {
    payload = verifyAccessToken(header.slice(7));
  } catch {
    throw new AppError('Invalid or expired token. Please log in again.', 401);
  }

  const user = await User.findByPk(payload.sub);
  if (!user || !user.isActive) throw new AppError('This account is not available.', 401);

  req.user = user;
  next();
});

exports.requireSuperAdmin = (req, res, next) =>
  next(req.user.isSuperAdmin() ? undefined : new AppError('You do not have permission to do this.', 403));

// Tenant isolation: the organization ALWAYS comes from the user's membership, never from the request.
exports.requireTenant = asyncHandler(async (req, res, next) => {
  const membership = await OrganizationMember.findOne({
    where: { userId: req.user.id },
    include: [{ model: Organization, as: 'organization', required: true }],
  });
  if (!membership) throw new AppError('You do not belong to an organization.', 403);
  if (!membership.organization.isActive()) throw new AppError('Your organization is not active. Contact support.', 403);
  if (membership.role !== 'TENANT_ADMIN' && req.method !== 'GET') {
    throw new AppError('You have read-only access.', 403);
  }

  req.organization = membership.organization;
  next();
});
