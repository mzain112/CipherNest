// models/ConsumerRole.js  (roles inside the tenant's own API: Customer, Support ...)
module.exports = (sequelize, DataTypes) => {
  const ConsumerRole = sequelize.define('ConsumerRole', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    name: { type: DataTypes.STRING(80), allowNull: false },
  }, {
    tableName: 'consumer_roles',
    timestamps: false,
    indexes: [
      { name: 'uq_crole_org', unique: true, fields: ['organizationId', 'id'] },
      { name: 'uq_crole_name', unique: true, fields: ['organizationId', 'name'] },
    ],
  });

  ConsumerRole.associate = (db) => {
    ConsumerRole.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId' });
    ConsumerRole.hasMany(db.PolicyAccessRule, { as: 'accessRules', foreignKey: 'consumerRoleId', onDelete: 'CASCADE' });
  };
  return ConsumerRole;
};
