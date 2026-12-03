


// models/User.js
const bcrypt = require('bcryptjs');
const AppError = require('../utils/AppError');

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;

module.exports = (sequelize, DataTypes) => {
  const User = sequelize.define('User', {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING(100), allowNull: false, validate: { len: [1, 100] } },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: { isEmail: true },
      set(v) { this.setDataValue('email', String(v).trim().toLowerCase()); },
    },
    passwordHash: { type: DataTypes.STRING(255), allowNull: false },

    // Virtual: pass `password` to create()/update(); it is hashed into passwordHash.
    password: { type: DataTypes.VIRTUAL },

    platformRole: {
      type: DataTypes.ENUM('SUPER_ADMIN', 'NONE'),
      allowNull: false,
      defaultValue: 'NONE',
    },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    mustChangePassword: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    mfaEnabled: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    mfaSecretEnc: { type: DataTypes.BLOB, allowNull: true },
    failedLogins: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lockedUntil: { type: DataTypes.DATE, allowNull: true },
    passwordChangedAt: { type: DataTypes.DATE, allowNull: true },
    lastLoginAt: { type: DataTypes.DATE, allowNull: true },
  }, {
    tableName: 'users',
    // Secrets never leave the model unless you ask: User.scope('withSecrets')
    defaultScope: { attributes: { exclude: ['passwordHash', 'mfaSecretEnc'] } },
    scopes: { withSecrets: {} },
  });

  // Hash the virtual `password` field before validation
  User.beforeValidate(async (user) => {
    if (user.password) {
      if (user.password.length < 8 || user.password.length > 128) {
        throw new AppError('Password must be between 8 and 128 characters.', 400);
      }
      user.passwordHash = await bcrypt.hash(user.password, 12);
      if (!user.isNewRecord) user.passwordChangedAt = new Date();
      user.password = undefined; // never keep plaintext on the instance
    }
  });

  // ---- instance helpers ----
  User.prototype.comparePassword = function (plain) {
    return bcrypt.compare(plain, this.passwordHash); // load with User.scope('withSecrets')
  };

  User.prototype.isLocked = function () {
    return !!this.lockedUntil && this.lockedUntil > new Date();
  };

  User.prototype.registerFailedLogin = async function () {
    const failed = this.failedLogins + 1;
    const update = { failedLogins: failed };
    if (failed >= MAX_FAILED_LOGINS) {
      update.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
      update.failedLogins = 0;
    }
    await this.update(update);
  };

  User.prototype.registerSuccessfulLogin = function () {
    return this.update({ failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() });
  };

  User.prototype.isSuperAdmin = function () { return this.platformRole === 'SUPER_ADMIN'; };

  User.prototype.toSafeObject = function () {
    return {
      id: this.id,
      name: this.name,
      email: this.email,
      platformRole: this.platformRole,
      mustChangePassword: this.mustChangePassword,
      mfaEnabled: this.mfaEnabled,
    };
  };

  User.associate = (db) => {
    User.hasMany(db.OrganizationMember, { as: 'memberships', foreignKey: 'userId', onDelete: 'CASCADE' });
    User.hasMany(db.Session, { as: 'sessions', foreignKey: 'userId', onDelete: 'CASCADE' });
    User.hasMany(db.UserToken, { as: 'tokens', foreignKey: 'userId', onDelete: 'CASCADE' });
    User.hasMany(db.ApiKey, { as: 'createdKeys', foreignKey: 'createdBy' });
    User.hasMany(db.AuditLog, { as: 'auditLogs', foreignKey: 'actorId', constraints: false });
  };

  return User;
};
