// models/IpBlocklist.js
module.exports = (sequelize, DataTypes) => {
  return sequelize.define('IpBlocklist', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    ip: { type: DataTypes.STRING(45), allowNull: false, unique: true },
    reason: { type: DataTypes.STRING(255), allowNull: true },
    expiresAt: { type: DataTypes.DATE, allowNull: true },
  }, { tableName: 'ip_blocklist', updatedAt: false });
};
