const crypto = require('crypto');
const { Op } = require('sequelize');
const { User, RefreshToken } = require('../models');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require('../utils/tokens');
// Adjust these two paths to match your project
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

// const DAY_MS = 24 * 60 * 60 * 1000;


const DAY_MS = 2 * 60 * 1000;

const cookieOptions = (maxAge) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  ...(maxAge ? { maxAge } : {}),
});

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

// Creates a session: signs tokens, stores the refresh token hash, sets the cookie
const startSession = async (user, res, remember) => {
  const days = remember ? 30 : 1;
  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user, days);

  await RefreshToken.create({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + days * DAY_MS),
    remember,
  });

  res.cookie('refreshToken',
              refreshToken, 
              cookieOptions(days * DAY_MS));

  return accessToken;
};

// POST /api/auth/register
exports.register = asyncHandler(async (req, res) => {
  const { name, password } = req.body;
  const email = normalizeEmail(req.body.email);

  const existing = await User.findOne({ where: { email }, attributes: ['id'] });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  let user;
  try {
    user = await User.create({ name, email, password });
  } catch (err) {
    // Covers two simultaneous requests with the same email
    if (err.name === 'SequelizeUniqueConstraintError') {
      throw new AppError('An account with this email already exists.', 409);
    }
    throw err;
  }

  const accessToken = await startSession(user, res, false);

  res.status(201).json({ status: 'success', accessToken, user: user.toSafeObject() });
});



// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { password, remember } = req.body;
  const email = normalizeEmail(req.body.email);

  // withSecrets scope is needed to read the password hash
  const user = await User.scope('withSecrets').findOne({ where: { email } });

  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password.', 401);
  }

  const accessToken = await startSession(user, res, Boolean(remember));

  res.status(200).json({ status: 'success', accessToken, user: user.toSafeObject() });
});




// POST /api/auth/refresh
exports.refresh = asyncHandler(async (req, res) => {
  const token = req.cookies && req.cookies.refreshToken;
  if (!token) throw new AppError('Refresh token missing.', 401);

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch (err) {
    res.clearCookie('refreshToken', cookieOptions());
    throw new AppError('Invalid or expired refresh token.', 401);
  }

  const stored = await RefreshToken.findOne({
    where: { userId: payload.sub, tokenHash: hashToken(token) },
  });

  // Valid JWT but not in the DB: it was already used or revoked (possible theft).
  // Revoke every session for this user.
  if (!stored) {
    await RefreshToken.destroy({ where: { userId: payload.sub } });
    res.clearCookie('refreshToken', cookieOptions());
    throw new AppError('Refresh token reuse detected. Please log in again.', 401);
  }

  if (stored.expiresAt < new Date()) {
    await stored.destroy();
    res.clearCookie('refreshToken', cookieOptions());
    throw new AppError('Refresh token expired. Please log in again.', 401);
  }

  const user = await User.findByPk(payload.sub);
  if (!user) {
    await stored.destroy();
    throw new AppError('User no longer exists.', 401);
  }

  // Rotate: remove the old token, issue a new one
  await stored.destroy();
  const accessToken = await startSession(user, res, stored.remember);

  res.status(200).json({ status: 'success', accessToken });
});

// POST /api/auth/logout
exports.logout = asyncHandler(async (req, res) => {
  const token = req.cookies && req.cookies.refreshToken;

  if (token) {
    await RefreshToken.destroy({ where: { tokenHash: hashToken(token) } });
  }

  res.clearCookie('refreshToken', cookieOptions());
  res.status(200).json({ status: 'success', message: 'Logged out.' });
});

// POST /api/auth/logout-all   (requires the auth middleware, which sets req.user)
exports.logoutAll = asyncHandler(async (req, res) => {
  await RefreshToken.destroy({ where: { userId: req.user.id } });

  res.clearCookie('refreshToken', cookieOptions());
  res.status(200).json({ status: 'success', message: 'Logged out from all devices.' });
});

// GET /api/auth/me   (requires the auth middleware, which sets req.user)
exports.me = asyncHandler(async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError('User not found.', 404);

  res.status(200).json({ status: 'success', user: user.toSafeObject() });
});

// POST /api/auth/forgot-password
exports.forgotPassword = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const user = await User.findOne({ where: { email } });

  // Same response whether or not the user exists, so emails can't be enumerated
  if (user) {
    const resetToken = crypto.randomBytes(32).toString('hex');

    user.resetPasswordToken = hashToken(resetToken);
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes
    await user.save();

    // TODO: email the link to the user, e.g.
    // `${process.env.FRONTEND_URL}/reset-password/${resetToken}`
    if (process.env.NODE_ENV !== 'production') {
      console.log(`Password reset token for ${email}: ${resetToken}`);
    }
  }

  res.status(200).json({
    status: 'success',
    message: 'If that email exists, a reset link has been sent.',
  });
});

// POST /api/auth/reset-password/:token
exports.resetPassword = asyncHandler(async (req, res) => {
  const user = await User.scope('withSecrets').findOne({
    where: {
      resetPasswordToken: hashToken(req.params.token),
      resetPasswordExpires: { [Op.gt]: new Date() },
    },
  });

  if (!user) throw new AppError('Reset token is invalid or has expired.', 400);

  user.password = req.body.password; // hashed by the beforeSave hook
  user.resetPasswordToken = null;
  user.resetPasswordExpires = null;
  await user.save();

  // Force re-login everywhere after a password reset
  await RefreshToken.destroy({ where: { userId: user.id } });

  res.status(200).json({
    status: 'success',
    message: 'Password updated. Please log in with your new password.',
  });
});




exports.logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;

  if (token) {
    await RefreshToken.destroy({ where: { tokenHash: hashToken(token) } });
  }

  res.clearCookie('refreshToken', refreshCookieOptions);
  res.status(200).json({ status: 'success', message: 'Logged out successfully.' });
});

// POST /api/auth/logout-all  (every device)
exports.logoutAll = asyncHandler(async (req, res) => {
  await RefreshToken.destroy({ where: { userId: req.user.id } });

  res.clearCookie('refreshToken', refreshCookieOptions);
  res.status(200).json({ status: 'success', message: 'Logged out from all devices.' });
});