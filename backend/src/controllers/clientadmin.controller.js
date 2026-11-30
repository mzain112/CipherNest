// controllers/clientadmin.controller.js
const asyncHandler = require('../utils/asyncHandler');
const { User } = require('../models');

exports.dashboard = asyncHandler(async (req, res) => {
  res.json({ status: 'success', message: 'Client admin dashboard' });
});

exports.listUsers = asyncHandler(async (req, res) => {
  // Always scope by the client's company (tenant isolation)
  const users = await User.findAll({
    where: { clientId: req.user.clientId },
    attributes: ['id', 'name', 'email', 'role'],
  });
  res.json({ status: 'success', users });
});

exports.createUser = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const user = await User.create({
    name, email, password,
    role: 3,                      // client admin can only create normal users
    clientId: req.user.clientId,
  });
  res.status(201).json({ status: 'success', user: user.toSafeObject() });
});