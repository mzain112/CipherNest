// models/UserToken.js  (one-time tokens: password reset, email verification)
const crypto = require('crypto');

module.exports = (sequelize, DataTypes) => {
  const UserToken = sequelize.define('UserToken', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    type: { type: DataTypes.ENUM('password_reset', 'email_verify'), allowNull: false },
    tokenHash: { type: DataTypes.CHAR(64), allowNull: false },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    usedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    tableName: 'user_tokens',
    updatedAt: false,
    indexes: [{ name: 'idx_user_tokens_hash', fields: ['tokenHash'] }],
  });

  /** Returns { record, plainToken }; email the plainToken, store only the hash. */
  UserToken.issue = async (userId, type, ttlMinutes = 30) => {
    const plainToken = crypto.randomBytes(32).toString('base64url');
    const record = await UserToken.create({
      userId, type,
      tokenHash: crypto.createHash('sha256').update(plainToken).digest('hex'),
      expiresAt: new Date(Date.now() + ttlMinutes * 60 * 1000),
    });
    return { record, plainToken };
  };

  UserToken.associate = (db) => {
    UserToken.belongsTo(db.User, { as: 'user', foreignKey: 'userId', onDelete: 'CASCADE' });
  };
  return UserToken;
};
