const jwt = require('jsonwebtoken');
const crypto = require('crypto');

// The token only says WHO the user is. Role and organization are read from the DB on each request,
// so suspending a user or organization takes effect immediately.
const signAccessToken = (user) =>
  jwt.sign({ sub: String(user.id) }, process.env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    expiresIn: process.env.ACCESS_TOKEN_EXPIRES || '15m',
  });

const verifyAccessToken = (token) => jwt.verify(token, process.env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });

// Only hashes are stored in the DB, so a leaked DB can't be used to hijack sessions
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

const randomToken = () => crypto.randomBytes(32).toString('base64url');

module.exports = { signAccessToken, verifyAccessToken, hashToken, randomToken };
