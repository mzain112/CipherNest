// models/ConfigVersion.js  (tells the gateway "this tenant's config changed")
module.exports = (sequelize, DataTypes) => {
  const ConfigVersion = sequelize.define('ConfigVersion', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    organizationId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    version: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    changeType: { type: DataTypes.STRING(50), allowNull: false },
    publishedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    publishedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  }, {
    tableName: 'config_versions',
    timestamps: false,
    indexes: [{ name: 'uq_cfg', unique: true, fields: ['organizationId', 'version'] }],
  });

  /**
   * Call after ANY change to services/routes/policies/keys/org status.
   * Pass the same transaction you used for the change.
   */
  ConfigVersion.publish = async (organizationId, changeType, publishedBy = null, options = {}) => {
    const last = await ConfigVersion.max('version', {
      where: { organizationId }, transaction: options.transaction, lock: options.transaction ? true : undefined,
    });
    return ConfigVersion.create(
      { organizationId, version: (Number(last) || 0) + 1, changeType, publishedBy },
      { transaction: options.transaction }
    );
  };

  ConfigVersion.associate = (db) => {
    ConfigVersion.belongsTo(db.Organization, { as: 'organization', foreignKey: 'organizationId' });
  };
  return ConfigVersion;
};
