// models/AuditLog.js  (append-only: updates and deletes are blocked at model level)
const AppError = require('../utils/AppError');

module.exports = (sequelize, DataTypes) => {
  const AuditLog = sequelize.define('AuditLog', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    requestId: { type: DataTypes.CHAR(36), allowNull: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    actorId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    action: { type: DataTypes.STRING(80), allowNull: false },
    targetType: { type: DataTypes.STRING(50), allowNull: true },
    targetId: { type: DataTypes.STRING(50), allowNull: true },
    status: { type: DataTypes.ENUM('success', 'denied', 'error'), allowNull: false },
    ip: { type: DataTypes.STRING(45), allowNull: true },
    meta: { type: DataTypes.JSON, allowNull: true },   // before/after values, never secrets
  }, {
    tableName: 'audit_logs',
    updatedAt: false,
    indexes: [
      { name: 'idx_audit_org', fields: ['organizationId', 'createdAt'] },
      { name: 'idx_audit_actor', fields: ['actorId', 'createdAt'] },
    ],
    hooks: {
      beforeUpdate: () => { throw new AppError('Audit logs are append-only.', 500); },
      beforeDestroy: () => { throw new AppError('Audit logs are append-only.', 500); },
    },
  });

  AuditLog.associate = (db) => {
    AuditLog.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId', constraints: false });
    AuditLog.belongsTo(db.User, { as: 'actor', foreignKey: 'actorId', constraints: false });
  };
  return AuditLog;
};
