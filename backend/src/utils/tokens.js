const jwt = require('jsonwebtoken');
const crypto = require('crypto');


const signAccessToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_ACCESS_SECRET, {
    expiresIn: process.env.ACCESS_TOKEN_EXPIRES || '15m',
  });


const signRefreshToken = (user, days) =>
  jwt.sign({ sub: user.id }, process.env.JWT_REFRESH_SECRET, { expiresIn: `${days}d` });


const verifyAccessToken = (token) => jwt.verify(token, process.env.JWT_ACCESS_SECRET);


const verifyRefreshToken = (token) => jwt.verify(token, process.env.JWT_REFRESH_SECRET);


// Only hashes are stored in the DB, so a leaked DB can't be used to hijack sessions
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

module.exports = {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  hashToken,
};

