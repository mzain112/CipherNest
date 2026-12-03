// models/RoutePolicy.js  (join table: which policies apply to which route)
const { assertSameOrg } = require('../utils/tenantGuard');

module.exports = (sequelize, DataTypes) => {
  const RoutePolicy = sequelize.define('RoutePolicy', {
    routeId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    policyId: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    executionOrder: { type: DataTypes.SMALLINT, allowNull: false, defaultValue: 100 },
  }, {
    tableName: 'route_policies',
    timestamps: false,
    hooks: {
      beforeCreate: async (rp, options) => {
        await assertSameOrg(sequelize.models.ApiRoute, rp.routeId, rp.organizationId, 'Route', options);
        await assertSameOrg(sequelize.models.Policy, rp.policyId, rp.organizationId, 'Policy', options);
      },
    },
  });

  RoutePolicy.associate = (db) => {
    RoutePolicy.belongsTo(db.ApiRoute, { as: 'route', foreignKey: 'routeId', onDelete: 'CASCADE' });
    RoutePolicy.belongsTo(db.Policy, { as: 'policy', foreignKey: 'policyId', onDelete: 'CASCADE' });
  };
  return RoutePolicy;
};
