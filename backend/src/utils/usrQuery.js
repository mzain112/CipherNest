// utils/userQuery.js
const { Op } = require('sequelize');

const SAFE_ATTRIBUTES = ['id', 'name', 'email', 'role', 'clientId', 'isActive', 'createdAt'];
const SORTABLE = ['name', 'email', 'role', 'createdAt'];

exports.buildUserQuery = (query, baseWhere = {}) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100); // cap at 100
  const offset = (page - 1) * limit;

  const where = { ...baseWhere };

  // ?search=john  (name or email)
  if (query.search) {
    const term = `%${String(query.search).trim()}%`;
    where[Op.or] = [{ name: { [Op.like]: term } }, { email: { [Op.like]: term } }];
  }

  // ?role=3
  if (query.role && [1, 2, 3].includes(Number(query.role))) {
    where.role = Number(query.role);
  }

  // ?isActive=true
  if (query.isActive === 'true' || query.isActive === 'false') {
    where.isActive = query.isActive === 'true';
  }

  // ?sortBy=createdAt&order=desc  (whitelisted, so no arbitrary column access)
  const sortBy = SORTABLE.includes(query.sortBy) ? query.sortBy : 'createdAt';
  const order = String(query.order).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  return {
    page,
    limit,
    options: { where, attributes: SAFE_ATTRIBUTES, order: [[sortBy, order]], limit, offset },
  };
};

exports.paginated = (result, page, limit) => ({
  total: result.count,
  page,
  limit,
  totalPages: Math.ceil(result.count / limit),
});