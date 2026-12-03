// models/ApiConsumer.js  (an application that calls the tenant's API)
module.exports = (sequelize, DataTypes) => {
  const ApiConsumer = sequelize.define('ApiConsumer', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    name: { type: DataTypes.STRING(120), allowNull: false },
    description: { type: DataTypes.STRING(500), allowNull: true },
    status: { type: DataTypes.ENUM('active', 'suspended', 'revoked'), allowNull: false, defaultValue: 'active' },
  }, {
    tableName: 'api_consumers',
    indexes: [{ name: 'uq_consumer_org', unique: true, fields: ['organizationId', 'id'] }],
  });

  ApiConsumer.associate = (db) => {
    ApiConsumer.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId' });
    ApiConsumer.hasMany(db.ApiKey, { as: 'keys', foreignKey: 'consumerId', onDelete: 'CASCADE' });
    ApiConsumer.hasMany(db.RequestLog, { as: 'requestLogs', foreignKey: 'consumerId', constraints: false });
  };
  return ApiConsumer;
};
