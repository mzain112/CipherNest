const { User } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/tokens');

// Protects a route: requires "Authorization: Bearer <accessToken>"
exports.protect = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw new AppError('You are not logged in.', 401);
  }

  let payload;
  try {
    payload = verifyAccessToken(header.split(' ')[1]);
  } catch (err) {
    // Turn JWT errors (invalid/expired) into a clean 401 instead of a 500
    throw new AppError('Invalid or expired token. Please log in again.', 401);
  }

  const user = await User.findByPk(payload.sub);
  if (!user) throw new AppError('This account no longer exists.', 401);

  req.user = user; // has id, name, email, role
  next();
});

// Role guard, use after protect: router.get('/x', protect, restrictTo('admin'), handler)
exports.restrictTo =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(new AppError('You do not have permission to do this.', 403));
    }
    next();
  };





// const User = require('../models/User');
// const AppError = require('../utils/AppError');
// const asyncHandler = require('../utils/asyncHandler');
// const { verifyAccessToken } = require('../utils/tokens');

// // Protects a route: requires "Authorization: Bearer <accessToken>"
// exports.protect = asyncHandler(async (req, res, next) => {
//   const header = req.headers.authorization;
//   if (!header || !header.startsWith('Bearer ')) {
//     throw new AppError('You are not logged in.', 401);
//   }

//   const payload = verifyAccessToken(header.split(' ')[1]); // throws on invalid/expired
//   const user = await User.findById(payload.sub);
//   if (!user) throw new AppError('This account no longer exists.', 401);

//   req.user = user;
//   next();
// });

// // Role guard, use after protect: router.get('/x', protect, restrictTo('admin'), handler)
// exports.restrictTo =
//   (...roles) =>
//   (req, res, next) => {
//     if (!roles.includes(req.user.role)) {
//       return next(new AppError('You do not have permission to do this.', 403));
//     }
//     next();
//   };