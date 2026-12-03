// models/LoginAttempt.js
module.exports = (sequelize, DataTypes) => {
  const LoginAttempt = sequelize.define('LoginAttempt', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    email: { type: DataTypes.STRING(255), allowNull: false },
    ip: { type: DataTypes.STRING(45), allowNull: false },
    success: { type: DataTypes.BOOLEAN, allowNull: false },
    reason: { type: DataTypes.STRING(50), allowNull: true },
  }, {
    tableName: 'login_attempts',
    updatedAt: false,
    indexes: [
      { name: 'idx_attempts_email_time', fields: ['email', 'createdAt'] },
      { name: 'idx_attempts_ip_time', fields: ['ip', 'createdAt'] },
    ],
  });
  return LoginAttempt;
};
