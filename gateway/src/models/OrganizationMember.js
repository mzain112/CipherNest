// models/OrganizationMember.js
// Tenant roles live here (not on users) so access is always tied to an organization.
module.exports = (sequelize, DataTypes) => {
  const OrganizationMember = sequelize.define('OrganizationMember', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    role: {
      type: DataTypes.ENUM('TENANT_ADMIN', 'TENANT_VIEWER'),
      allowNull: false,
      defaultValue: 'TENANT_ADMIN',
    },
  }, {
    tableName: 'organization_members',
    updatedAt: false,
    indexes: [{ name: 'uq_member', unique: true, fields: ['organizationId', 'userId'] }],
  });

  OrganizationMember.associate = (db) => {
    OrganizationMember.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId' });
    OrganizationMember.belongsTo(db.User, { as: 'user', foreignKey: 'userId', onDelete: 'CASCADE' });
  };

  return OrganizationMember;
};
