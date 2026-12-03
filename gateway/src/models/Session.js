// models/Session.js
// One row per logged-in dashboard device. `id` is the "sid" inside the access JWT.
module.exports = (sequelize, DataTypes) => {
  const Session = sequelize.define('Session', {
    id: { type: DataTypes.UUID, primaryKey: true, defaultValue: DataTypes.UUIDV4 },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    refreshHash: { type: DataTypes.CHAR(64), allowNull: false },   // sha256 of refresh token
    familyId: { type: DataTypes.UUID, allowNull: false },          // rotation / reuse detection
    ip: { type: DataTypes.STRING(45), allowNull: true },
    userAgent: { type: DataTypes.STRING(255), allowNull: true },
    expiresAt: { type: DataTypes.DATE, allowNull: false },
    revokedAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    tableName: 'sessions',
    updatedAt: false,
    indexes: [
      { name: 'idx_sess_user', fields: ['userId'] },
      { name: 'idx_sess_refresh', fields: ['refreshHash'] },
    ],
  });

  Session.prototype.isActive = function () {
    return !this.revokedAt && this.expiresAt > new Date();
  };

  Session.associate = (db) => {
    Session.belongsTo(db.User, { as: 'user', foreignKey: 'userId', onDelete: 'CASCADE' });
  };

  return Session;
};
