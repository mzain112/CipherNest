// models/PolicyAccessRule.js   Customer | GET accounts | ALLOW
// Note: MySQL allows duplicate rows when routeId IS NULL in a unique index; dedupe in the service layer.
const { assertSameOrg } = require('../utils/tenantGuard');



module.exports = (sequelize, DataTypes) => {
  const PolicyAccessRule = sequelize.define('PolicyAccessRule', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    policyId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    consumerRoleId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    routeId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },   // NULL = every route using the policy
    effect: { type: DataTypes.ENUM('ALLOW', 'DENY'), allowNull: false },
  },{
    tableName: 'policy_access_rules',
    timestamps: false,
    indexes: [{ name: 'uq_rule', unique: true, fields: ['policyId', 'consumerRoleId', 'routeId'] }],
    hooks: {
      beforeSave: async (r, options) => {
        await assertSameOrg(sequelize.models.Policy, r.policyId, r.organizationId, 'Policy', options);
        await assertSameOrg(sequelize.models.ConsumerRole, r.consumerRoleId, r.organizationId, 'Role', options);
        await assertSameOrg(sequelize.models.ApiRoute, r.routeId, r.organizationId, 'Route', options);
      },
    },
  });

  PolicyAccessRule.associate = (db) => {
    PolicyAccessRule.belongsTo(db.Policy, { as: 'policy', foreignKey: 'policyId', onDelete: 'CASCADE' });
    PolicyAccessRule.belongsTo(db.ConsumerRole, { as: 'role', foreignKey: 'consumerRoleId', onDelete: 'CASCADE' });
    PolicyAccessRule.belongsTo(db.ApiRoute, { as: 'route', foreignKey: 'routeId', onDelete: 'CASCADE' });
  };
  return PolicyAccessRule;
};
