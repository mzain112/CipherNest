// models/RequestLog.js  (written by the gateway; partitioned by createdAt in SQL)
module.exports = (sequelize, DataTypes) => {
  const RequestLog = sequelize.define('RequestLog', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    // part of the composite PK because the table is partitioned by createdAt
    createdAt: { type: DataTypes.DATE, primaryKey: true, allowNull: false, defaultValue: DataTypes.NOW },
    requestId: { type: DataTypes.CHAR(36), allowNull: false },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    routeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    consumerId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    apiKeyId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    method: { type: DataTypes.STRING(10), allowNull: false },
    path: { type: DataTypes.STRING(500), allowNull: false },
    statusCode: { type: DataTypes.SMALLINT, allowNull: false },
    decision: { type: DataTypes.ENUM('allowed', 'denied', 'rate_limited', 'error'), allowNull: false },
    denyReason: { type: DataTypes.STRING(60), allowNull: true },
    errorDetail: { type: DataTypes.STRING(500), allowNull: true },   // the real error; super admin only
    latencyMs: { type: DataTypes.INTEGER, allowNull: true },
    upstreamStatus: { type: DataTypes.SMALLINT, allowNull: true },
    clientIp: { type: DataTypes.STRING(45), allowNull: true },
  }, {
    tableName: 'request_logs',
    updatedAt: false,
    indexes: [
      { name: 'idx_rl_org_time', fields: ['organizationId', 'createdAt'] },
      { name: 'idx_rl_route_time', fields: ['routeId', 'createdAt'] },
    ],
  });

  // No DB-level FKs on purpose: fast inserts, and logs outlive deleted routes/consumers.
  RequestLog.associate = (db) => {
    RequestLog.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId', constraints: false });
    RequestLog.belongsTo(db.ApiRoute, { as: 'route', foreignKey: 'routeId', constraints: false });
    RequestLog.belongsTo(db.ApiConsumer, { as: 'consumer', foreignKey: 'consumerId', constraints: false });
  };
  return RequestLog;
};
