const crypto = require('crypto');
const { Op } = require('sequelize');
const bcrypt = require('bcryptjs');
const { sequelize, User, Session, UserToken, LoginAttempt, OrganizationMember, Organization } = require('../models');
const { signAccessToken, hashToken, randomToken } = require('../utils/tokens');
const { refreshCookieOptions } = require('../config/cokkies');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

const HOUR_MS = 60 * 60 * 1000;
const SESSION_MS = 12 * HOUR_MS;
const REMEMBER_MS = 30 * 24 * HOUR_MS;
const ROTATION_GRACE_MS = 10_000;   // two browser tabs may refresh with the same cookie at once
const COOKIE = 'refreshToken';

// Compared against when the email is unknown, so response time doesn't reveal which emails exist
const DUMMY_HASH = bcrypt.hashSync(randomToken(), 12);

const createSession = async (req, res, userId, { familyId = crypto.randomUUID(), expiresAt }) => {
  const token = randomToken();
  await Session.create({
    userId, familyId, expiresAt,
    refreshHash: hashToken(token),
    ip: req.ip,
    userAgent: (req.headers['user-agent'] || '').slice(0, 255),
  });
  res.cookie(COOKIE, token, { ...refreshCookieOptions, expires: expiresAt });
};

const profile = async (user) => {
  const membership = await OrganizationMember.findOne({
    where: { userId: user.id },
    include: [{ model: Organization, as: 'organization', attributes: ['id', 'name', 'slug', 'status'] }],
  });
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.isSuperAdmin() ? 'SUPER_ADMIN' : (membership?.role ?? null),
    organization: membership?.organization ?? null,
  };
};

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  if (!email || !password) throw new AppError('Email and password are required.', 400);

  const user = await User.scope('withSecrets').findOne({ where: { email } });
  const locked = !!user?.isLocked();
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  const success = !!user && passwordOk && !locked && user.isActive;

  await LoginAttempt.create({
    email: email.slice(0, 255), ip: req.ip, success,
    reason: success ? null : !user ? 'unknown_email' : locked ? 'locked' : !passwordOk ? 'bad_password' : 'inactive',
  });

  if (!success) {
    if (user && !locked && !passwordOk) await user.registerFailedLogin();
    throw new AppError('Invalid email or password, or the account is temporarily locked.', 401);
  }

  await user.registerSuccessfulLogin();
  const expiresAt = new Date(Date.now() + (req.body.remember === true ? REMEMBER_MS : SESSION_MS));
  await createSession(req, res, user.id, { expiresAt });
  res.json({ status: 'success', accessToken: signAccessToken(user), user: await profile(user) });
});

// POST /api/auth/refresh   (rotates the refresh token on every use)
exports.refresh = asyncHandler(async (req, res) => {
  const fail = () => {
    res.clearCookie(COOKIE, refreshCookieOptions);
    throw new AppError('Please log in again.', 401);
  };

  const token = req.cookies?.[COOKIE];
  if (!token) throw new AppError('Please log in again.', 401);
  const session = await Session.findOne({ where: { refreshHash: hashToken(token) } });
  if (!session || session.expiresAt <= new Date()) return fail();

  // Atomic: only one request can win the rotation
  const [rotated] = await Session.update({ revokedAt: new Date() }, { where: { id: session.id, revokedAt: null } });
  if (!rotated) {
    await session.reload();
    const familyAlive = await Session.count({
      where: { familyId: session.familyId, revokedAt: null, expiresAt: { [Op.gt]: new Date() } },
    });
    const recent = session.revokedAt && Date.now() - session.revokedAt.getTime() < ROTATION_GRACE_MS;
    if (!recent || !familyAlive) {
      // An old token was replayed: it may be stolen, so end the whole session family
      await Session.update({ revokedAt: new Date() }, { where: { familyId: session.familyId, revokedAt: null } });
      return fail();
    }
  }

  const user = await User.findByPk(session.userId);
  if (!user?.isActive) return fail();

  await createSession(req, res, user.id, { familyId: session.familyId, expiresAt: session.expiresAt });
  res.json({ status: 'success', accessToken: signAccessToken(user), user: await profile(user) });
});

// POST /api/auth/logout
exports.logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[COOKIE];
  const session = token && (await Session.findOne({ where: { refreshHash: hashToken(token) } }));
  if (session) {
    await Session.update({ revokedAt: new Date() }, { where: { familyId: session.familyId, revokedAt: null } });
  }
  res.clearCookie(COOKIE, refreshCookieOptions);
  res.json({ status: 'success' });
});

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  res.json({ status: 'success', user: await profile(req.user) });
});

// POST /api/auth/set-password   (invite link and password reset)
exports.setPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body ?? {};
  if (typeof token !== 'string' || typeof password !== 'string') throw new AppError('Token and password are required.', 400);
  if (password.length < 10 || password.length > 72) throw new AppError('Use a password between 10 and 72 characters.', 422);

  await sequelize.transaction(async (transaction) => {
    const where = { tokenHash: hashToken(token), type: 'password_reset', usedAt: null, expiresAt: { [Op.gt]: new Date() } };
    const record = await UserToken.findOne({ where, transaction, lock: true });
    if (!record) throw new AppError('This link is invalid or has expired. Ask for a new one.', 400);

    const user = await User.scope('withSecrets').findByPk(record.userId, { transaction });
    user.password = password;
    await user.validate();          // hashes `password` into passwordHash
    user.set({ mustChangePassword: false, failedLogins: 0, lockedUntil: null });
    await user.save({ transaction });
    await record.update({ usedAt: new Date() }, { transaction });
    await Session.update({ revokedAt: new Date() }, { where: { userId: user.id, revokedAt: null }, transaction });
  });

  res.json({ status: 'success', message: 'Password saved. You can log in now.' });
});
