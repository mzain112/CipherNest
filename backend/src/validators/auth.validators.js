const { body } = require('express-validator');

const email = body('email').trim().isEmail().withMessage('Enter a valid email address.').normalizeEmail();
const password = body('password')
  .isLength({ min: 8 })
  .withMessage('Password must be at least 8 characters.');

exports.registerRules = [
  body('name').trim().notEmpty().withMessage('Name is required.').isLength({ max: 80 }),
  email,
  password,
];

exports.loginRules = [email, body('password').notEmpty().withMessage('Password is required.')];

exports.forgotRules = [email];

exports.resetRules = [
  body('token').notEmpty().withMessage('Reset token is required.'),
  password,
];