// models/Organization.js
const RESERVED_SLUGS = ['api', 'admin', 'auth', 'health', 'static', 'ciphernest', 'gateway', 'superadmin'];

module.exports = (sequelize, DataTypes) => {
  const Organization = sequelize.define('Organization', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    slug: {
      type: DataTypes.STRING(60),
      allowNull: false,
      unique: true,
      set(v) { this.setDataValue('slug', String(v).trim().toLowerCase()); },
      validate: {
        is: { args: /^[a-z0-9]+(-[a-z0-9]+)*$/, msg: 'Slug may contain only lowercase letters, numbers and single hyphens.' },
        len: [2, 60],
        notReserved(v) {
          if (RESERVED_SLUGS.includes(v)) throw new Error('This slug is reserved.');
        },
      },
    },
    name: { type: DataTypes.STRING(150), allowNull: false },
    status: {
      type: DataTypes.ENUM('pending', 'active', 'suspended'),
      allowNull: false,
      defaultValue: 'pending',
    },
    contactEmail: { type: DataTypes.STRING(255), allowNull: false, validate: { isEmail: true } },
    // Websites that may call this company's API from a browser, e.g. ["https://app.example.com"]
    allowedOrigins: { type: DataTypes.JSON, allowNull: true },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  }, {
    tableName: 'organizations',
    indexes: [{ name: 'idx_org_status', fields: ['status'] }],
  });

  Organization.prototype.isActive = function () { return this.status === 'active'; };

  Organization.associate = (db) => {
    Organization.belongsTo(db.User, { as: 'creator', foreignKey: 'createdBy' });
    Organization.hasMany(db.OrganizationMember, { as: 'members', foreignKey: 'organizationId' });
    Organization.hasMany(db.Service, { as: 'services', foreignKey: 'organizationId' });
    Organization.hasMany(db.ApiRoute, { as: 'routes', foreignKey: 'organizationId' });
    Organization.hasMany(db.Policy, { as: 'policies', foreignKey: 'organizationId' });
    Organization.hasMany(db.ConsumerRole, { as: 'consumerRoles', foreignKey: 'organizationId' });
    Organization.hasMany(db.ApiConsumer, { as: 'consumers', foreignKey: 'organizationId' });
    Organization.hasMany(db.ApiKey, { as: 'apiKeys', foreignKey: 'organizationId' });
    Organization.hasMany(db.ConfigVersion, { as: 'configVersions', foreignKey: 'organizationId' });
    Organization.hasMany(db.AuditLog, { as: 'auditLogs', foreignKey: 'organizationId' });
  };

  return Organization;
};
