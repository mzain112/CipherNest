const { UserToken } = require('../models');

const INVITE_TTL_MINUTES = 72 * 60;

// Creates a one-time link where the user chooses a password. Any older unused link stops working.
// The token sits in the URL fragment, so browsers never send it to a server in the request line.
exports.createInviteLink = async (userId) => {
  await UserToken.update({ usedAt: new Date() }, { where: { userId, type: 'password_reset', usedAt: null } });
  const { plainToken } = await UserToken.issue(userId, 'password_reset', INVITE_TTL_MINUTES);
  return `${process.env.CLIENT_URL || 'http://localhost:4200'}/set-password#${plainToken}`;
};
