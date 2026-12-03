// models/ApiRoute.js
// Public URL = /{org.slug}{gatewayPath}   e.g. /abc-banking/accounts/:id
const { assertSameOrg } = require('../utils/tenantGuard');

module.exports = (sequelize, DataTypes) => {
  const ApiRoute = sequelize.define('ApiRoute', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    serviceId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    method: { type: DataTypes.ENUM('GET', 'POST', 'PUT', 'PATCH', 'DELETE'), allowNull: false },
    gatewayPath: {
      type: DataTypes.STRING(300),
      allowNull: false,
      validate: {
        is: { args: /^\/[A-Za-z0-9\-._~/:]*$/, msg: 'Path must start with / and contain only URL-safe characters and :params.' },
        noTraversal(v) { if (v.includes('..') || v.includes('//')) throw new Error('Invalid path.'); },
      },
    },
    upstreamPath: {
      type: DataTypes.STRING(300),
      allowNull: false,
      validate: {
        is: { args: /^\/[A-Za-z0-9\-._~/:]*$/, msg: 'Upstream path must start with / and contain only URL-safe characters and :params.' },
        noTraversal(v) { if (v.includes('..') || v.includes('//')) throw new Error('Invalid path.'); },
      },
    },
    stripPrefix: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    status: { type: DataTypes.ENUM('active', 'disabled'), allowNull: false, defaultValue: 'active' },
  }, {
    tableName: 'api_routes',
    indexes: [
      { name: 'uq_route_org', unique: true, fields: ['organizationId', 'id'] },
      { name: 'uq_route_path', unique: true, fields: ['organizationId', 'method', 'gatewayPath'] },
    ],
    hooks: {
      beforeSave: async (route, options) => {
        if (route.isNewRecord || route.changed('serviceId')) {
          await assertSameOrg(sequelize.models.Service, route.serviceId, route.organizationId, 'Service', options);
        }
      },
    },
  });

  ApiRoute.associate = (db) => {
    ApiRoute.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId' });
    ApiRoute.belongsTo(db.Service, { as: 'service', foreignKey: 'serviceId' });
    ApiRoute.hasMany(db.RoutePolicy, { as: 'routePolicies', foreignKey: 'routeId', onDelete: 'CASCADE' });
    ApiRoute.hasMany(db.PolicyAccessRule, { as: 'accessRules', foreignKey: 'routeId', onDelete: 'CASCADE' });
    ApiRoute.hasMany(db.RequestLog, { as: 'requestLogs', foreignKey: 'routeId', constraints: false });
  };
  return ApiRoute;
};
