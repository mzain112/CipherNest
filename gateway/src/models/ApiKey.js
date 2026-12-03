// models/ApiKey.js   Only a sha256 hash is stored; the full key is shown once at creation.
const crypto = require('crypto');
const { Op } = require('sequelize');
const { assertSameOrg } = require('../utils/tenantGuard');

const KEY_PREFIX = 'cn_live_';

module.exports = (sequelize, DataTypes) => {
  const ApiKey = sequelize.define('ApiKey', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    consumerId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    keyPrefix: { type: DataTypes.CHAR(8), allowNull: false },
    keyHash: { type: DataTypes.CHAR(64), allowNull: false, unique: true },
    scopes: { type: DataTypes.JSON, allowNull: true },
    expiresAt: { type: DataTypes.DATE, allowNull: true },
    lastUsedAt: { type: DataTypes.DATE, allowNull: true },
    revokedAt: { type: DataTypes.DATE, allowNull: true },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  }, {
    tableName: 'api_keys',
    updatedAt: false,
    indexes: [{ name: 'idx_key_consumer', fields: ['consumerId'] }],
    hooks: {
      beforeCreate: (k, options) =>
        assertSameOrg(sequelize.models.ApiConsumer, k.consumerId, k.organizationId, 'Consumer', options),
    },
  });

  ApiKey.hash = (plain) => crypto.createHash('sha256').update(plain).digest('hex');

  /** Creates a key. Returns { record, plainKey } - show plainKey to the user ONCE. */
  ApiKey.generate = async ({ organizationId, consumerId, createdBy, expiresAt = null, scopes = null }, options = {}) => {
    const secret = crypto.randomBytes(32).toString('base64url');
    const plainKey = `${KEY_PREFIX}${secret}`;
    const record = await ApiKey.create({
      organizationId, consumerId, createdBy, expiresAt, scopes,
      keyPrefix: secret.slice(0, 8),
      keyHash: ApiKey.hash(plainKey),
    }, options);
    return { record, plainKey };
  };

  /** Gateway lookup: valid, not revoked, not expired, consumer active. */
  ApiKey.findActiveByPlainKey = async (plainKey) => {
    if (typeof plainKey !== 'string' || !plainKey.startsWith(KEY_PREFIX) || plainKey.length > 100) return null;
    return ApiKey.findOne({
      where: {
        keyHash: ApiKey.hash(plainKey),
        revokedAt: null,
        [Op.or]: [{ expiresAt: null }, { expiresAt: { [Op.gt]: new Date() } }],
      },
      include: [{ model: sequelize.models.ApiConsumer, as: 'consumer', where: { status: 'active' }, required: true }],
    });
  };

  ApiKey.associate = (db) => {
    ApiKey.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId' });
    ApiKey.belongsTo(db.ApiConsumer, { as: 'consumer', foreignKey: 'consumerId', onDelete: 'CASCADE' });
    ApiKey.belongsTo(db.User, { as: 'creator', foreignKey: 'createdBy' });
  };
  return ApiKey;
};
