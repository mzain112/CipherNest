// models/Policy.js
const TYPES = ['API_KEY', 'JWT_AUTH', 'RATE_LIMIT', 'IP_ALLOWLIST', 'HTTPS_ONLY', 'ACCESS_RULES'];
const ASYMMETRIC = ['RS256', 'RS384', 'RS512', 'ES256', 'ES384', 'ES512', 'PS256', 'PS384', 'PS512'];

module.exports = (sequelize, DataTypes) => {
  const Policy = sequelize.define('Policy', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    name: { type: DataTypes.STRING(120), allowNull: false },
    policyType: { type: DataTypes.ENUM(...TYPES), allowNull: false },
    configuration: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
    status: { type: DataTypes.ENUM('active', 'disabled'), allowNull: false, defaultValue: 'active' },
    version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
  }, {
    tableName: 'policies',
    indexes: [
      { name: 'uq_policy_org', unique: true, fields: ['organizationId', 'id'] },
      { name: 'uq_policy_name', unique: true, fields: ['organizationId', 'name'] },
    ],
    validate: {
      configMatchesType() {
        const c = this.configuration || {};
        switch (this.policyType) {
          case 'RATE_LIMIT':
            if (!Number.isInteger(c.limit) || c.limit < 1 || !Number.isInteger(c.windowSeconds) || c.windowSeconds < 1)
              throw new Error('RATE_LIMIT needs integer "limit" and "windowSeconds".');
            break;
          case 'IP_ALLOWLIST':
            if (!Array.isArray(c.cidrs) || c.cidrs.length === 0) throw new Error('IP_ALLOWLIST needs a non-empty "cidrs" array.');
            break;
          case 'JWT_AUTH':
            if (!c.jwksUrl || !c.issuer || !c.audience) throw new Error('JWT_AUTH needs "jwksUrl", "issuer" and "audience".');
            if (c.algorithm && !ASYMMETRIC.includes(c.algorithm)) throw new Error('JWT_AUTH only supports asymmetric algorithms.');
            try { if (new URL(c.jwksUrl).protocol !== 'https:') throw new Error(); } catch { throw new Error('jwksUrl must be an https URL.'); }
            break;
          default: break;
        }
      },
    },
    hooks: {
      // bump version whenever the rules change
      beforeUpdate: (p) => { if (p.changed('configuration') || p.changed('status')) p.version += 1; },
    },
  });

  Policy.TYPES = TYPES;

  Policy.associate = (db) => {
    Policy.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId' });
    Policy.hasMany(db.RoutePolicy, { as: 'routePolicies', foreignKey: 'policyId', onDelete: 'CASCADE' });
    Policy.hasMany(db.PolicyAccessRule, { as: 'accessRules', foreignKey: 'policyId', onDelete: 'CASCADE' });
  };
  return Policy;
};
