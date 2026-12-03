// models/SecurityEvent.js
module.exports = (sequelize, DataTypes) => {
  const SecurityEvent = sequelize.define('SecurityEvent', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    eventType: { type: DataTypes.STRING(60), allowNull: false },
    severity: { type: DataTypes.ENUM('low', 'medium', 'high', 'critical'), allowNull: false },
    ip: { type: DataTypes.STRING(45), allowNull: true },
    details: { type: DataTypes.JSON, allowNull: true },
  }, {
    tableName: 'security_events',
    updatedAt: false,
    indexes: [
      { name: 'idx_se_org_time', fields: ['organizationId', 'createdAt'] },
      { name: 'idx_se_type', fields: ['eventType', 'createdAt'] },
    ],
  });

  SecurityEvent.associate = (db) => {
    SecurityEvent.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId', constraints: false });
  };
  return SecurityEvent;
};
