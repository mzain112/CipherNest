// models/RoleAccess.js

module.exports = (sequelize, DataTypes) =>
  sequelize.define('RoleAccess', {
    role:       { type: DataTypes.TINYINT, allowNull: false },
    pathPrefix: { type: DataTypes.STRING(200), allowNull: false },
    methods:    { type: DataTypes.STRING(50), allowNull: false, defaultValue: '*' }, // '*' or 'GET,POST'
  }, {
    tableName: 'role_access',
    indexes: [{ unique: true, fields: ['role', 'pathPrefix'] }],
  });