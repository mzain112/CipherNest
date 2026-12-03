// models/Service.js  (customer backend)
const { isBlockedHost } = require('../../safeAgent');

module.exports = (sequelize, DataTypes) => {
  const Service = sequelize.define('Service', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    name: { type: DataTypes.STRING(120), allowNull: false },
    baseUrl: {
      type: DataTypes.STRING(500),
      allowNull: false,
      set(v) { this.setDataValue('baseUrl', String(v).trim().replace(/\/+$/, '')); },
      validate: {
        // First SSRF layer (syntax only). The gateway re-checks the resolved IP on every connection.
        safeUrl(v) {
          let u;
          try { u = new URL(v); } catch { throw new Error('Base URL is not a valid URL.'); }
          if (u.protocol !== 'https:') throw new Error('Base URL must use https.');
          if (u.username || u.password) throw new Error('Credentials in the URL are not allowed.');
          if (isBlockedHost(u.hostname)) throw new Error('Internal or private addresses are not allowed.');
          if (u.search || u.hash) throw new Error('Base URL must not contain a query string or fragment.');
        },
      },
    },
    description: { type: DataTypes.STRING(500), allowNull: true },
    status: { type: DataTypes.ENUM('active', 'disabled'), allowNull: false, defaultValue: 'active' },
    lastValidatedAt: { type: DataTypes.DATE, allowNull: true },
    timeoutMs: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 10000, validate: { min: 1000, max: 60000 } },
  }, {
    tableName: 'services',
    indexes: [
      { name: 'uq_service_org', unique: true, fields: ['organizationId', 'id'] },
      { name: 'uq_service_name', unique: true, fields: ['organizationId', 'name'] },
    ],
  });

  Service.associate = (db) => {
    Service.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId' });
    Service.hasMany(db.ApiRoute, { as: 'routes', foreignKey: 'serviceId' });
  };
  return Service;
};
