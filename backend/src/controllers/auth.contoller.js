const crypto = require('crypto');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} = require('../utils/tokens');

const COOKIE_NAME = 'refreshToken';
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 5; // devices logged in at once

const cookieOptions = {
  httpOnly: true, // JS can't read it, which protects against XSS
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/api/auth', // only sent to auth routes
};

/**
 * Creates a new refresh token, stores its hash, sets the cookie
 * and returns a fresh access token.
 */
async function startSession(user, res, remember, oldHash = null) {
  const days = remember ? 30 : 1;
  const refreshToken = signRefreshToken(user, days);

  const now = new Date();
  user.refreshTokens = user.refreshTokens
    .filter((t) => t.expiresAt > now && t.tokenHash !== oldHash)
    .slice(-(MAX_SESSIONS - 1));

  user.refreshTokens.push({
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + days * DAY_MS),
    remember,
  });
  await user.save();

  // "Keep me logged in" -> persistent cookie; otherwise a session cookie
  res.cookie(COOKIE_NAME, refreshToken, {
    ...cookieOptions,
    ...(remember ? { maxAge: days * DAY_MS } : {}),
  });

  return signAccessToken(user);
}

// POST /api/auth/register
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (await User.exists({ email })) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const user = await User.create({ name, email, password });
  const accessToken = await startSession(user, res, false);

  res.status(201).json({ status: 'success', accessToken, user: user.toSafeObject() });
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password, remember = false } = req.body;

  const user = await User.findOne({ email }).select('+password +refreshTokens');
  // Same message for "no user" and "wrong password" so emails can't be probed
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid email or password.', 401);
  }

  const accessToken = await startSession(user, res, Boolean(remember));

  res.json({ status: 'success', accessToken, user: user.toSafeObject() });
});

// POST /api/auth/refresh  (reads the refresh cookie, rotates it)
exports.refresh = asyncHandler(async (req, res) => {
  const token = req.cookies[COOKIE_NAME];
  if (!token) throw new AppError('No refresh token.', 401);

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    res.clearCookie(COOKIE_NAME, cookieOptions);
    throw new AppError('Session expired. Please log in again.', 401);
  }

  const user = await User.findById(payload.sub).select('+refreshTokens');
  if (!user) throw new AppError('This account no longer exists.', 401);

  const hash = hashToken(token);
  const stored = user.refreshTokens.find((t) => t.tokenHash === hash);

  // Valid signature but not in DB = token was already used -> likely stolen.
  // Kill every session for this user.
  if (!stored) {
    user.refreshTokens = [];
    await user.save();
    res.clearCookie(COOKIE_NAME, cookieOptions);
    throw new AppError('Session is no longer valid. Please log in again.', 401);
  }

  const accessToken = await startSession(user, res, stored.remember, hash);
  res.json({ status: 'success', accessToken, user: user.toSafeObject() });
});

// POST /api/auth/logout
exports.logout = asyncHandler(async (req, res) => {
  const token = req.cookies[COOKIE_NAME];

  if (token) {
    const hash = hashToken(token);
    await User.updateOne(
      { 'refreshTokens.tokenHash': hash },
      { $pull: { refreshTokens: { tokenHash: hash } } }
    );
  }

  res.clearCookie(COOKIE_NAME, cookieOptions);
  res.json({ status: 'success', message: 'Logged out.' });
});

// POST /api/auth/logout-all  (protected)
exports.logoutAll = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user.id }, { $set: { refreshTokens: [] } });
  res.clearCookie(COOKIE_NAME, cookieOptions);
  res.json({ status: 'success', message: 'Logged out from all devices.' });
});

// GET /api/auth/me  (protected)
exports.me = asyncHandler(async (req, res) => {
  res.json({ status: 'success', user: req.user.toSafeObject() });
});

// POST /api/auth/forgot-password
exports.forgotPassword = asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email });

  if (user) {
    const resetToken = crypto.randomBytes(32).toString('hex');
    user.resetPasswordToken = hashToken(resetToken);
    user.resetPasswordExpires = new Date(Date.now() + 15 * 60 * 1000); // 15 min
    await user.save();

    const link = `${process.env.CLIENT_URL}/reset-password?token=${resetToken}`;
    // TODO: send this link by email (Nodemailer, SendGrid, etc.)
    console.log('Password reset link:', link);
  }

  // Same response whether or not the email exists
  res.json({ status: 'success', message: 'If that email exists, a reset link has been sent.' });
});

// POST /api/auth/reset-password
exports.resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;

  const user = await User.findOne({
    resetPasswordToken: hashToken(token),
    resetPasswordExpires: { $gt: new Date() },
  }).select('+resetPasswordToken +resetPasswordExpires +refreshTokens');

  if (!user) throw new AppError('This reset link is invalid or has expired.', 400);

  user.password = password;
  user.resetPasswordToken = undefined;
  user.resetPasswordExpires = undefined;
  user.refreshTokens = []; // log out everywhere after a password reset
  await user.save();

  res.clearCookie(COOKIE_NAME, cookieOptions);
  res.json({ status: 'success', message: 'Password updated. You can log in now.' });
});