// controllers/clientadmin.controller.js
const { buildUserQuery, paginated } = require('../utils/userQuery');

exports.listUsers = asyncHandler(async (req, res) => {
  // Tenant scope is forced from the token/DB, never from the query string
  const { page, limit, options } = buildUserQuery(req.query, {
    clientId: req.user.clientId,
    role: 3, // client admin only sees normal users; remove if they should see other client admins too
  });

  const result = await User.findAndCountAll(options);

  res.json({
    status: 'success',
    pagination: paginated(result, page, limit),
    users: result.rows,
  });
});