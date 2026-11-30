// controllers/superadmin.controller.js
const { buildUserQuery, paginated } = require('../utils/userQuery');

exports.listAllUsers = asyncHandler(async (req, res) => {
  const { page, limit, options } = buildUserQuery(req.query);
  const result = await User.findAndCountAll(options);

  res.json({
    status: 'success',
    pagination: paginated(result, page, limit),
    users: result.rows,
  });
});