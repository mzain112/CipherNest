// controllers/superadmin.controller.js
const asyncHandler = require('../utils/asyncHandler');
const { User } = require('../models');
const AppError = require('../utils/AppError');

exports.dashboard = asyncHandler(async (req, res) => {
  res.json({ status: 'success', message: 'Super admin dashboard' });
});

exports.listAllUsers = asyncHandler(async (req, res) => {
  const users = await User.findAll({ attributes: ['id', 'name', 'email', 'role', 'clientId'] });
  res.json({ status: 'success', users });
});

exports.updateUserRole = asyncHandler(async (req, res) => {
  const role = Number(req.body.role);
  if (![1, 2, 3].includes(role)) throw new AppError('Invalid role.', 400);
  await User.update({ role }, { where: { id: req.params.id } });
  res.json({ status: 'success' });
});

