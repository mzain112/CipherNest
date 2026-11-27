const { DataTypes, Model } = require('sequelize');
const bcrypt = require('bcryptjs');

module.exports = (sequelize) => {
  class User extends Model {
    static associate(models) {
      User.hasMany(models.RefreshToken, {
        foreignKey: 'userId',
        as: 'refreshTokens',
        onDelete: 'CASCADE',
      });
    }

    comparePassword(plain) {
      return bcrypt.compare(plain, this.password);
    }

    // Never leak sensitive fields in API responses
    toSafeObject() {
      return {
        id: this.id,
        name: this.name,
        email: this.email,
        role: this.role,
        createdAt: this.createdAt,
      };
    }
  }

  User.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
      },
      name: {
        type: DataTypes.STRING(80),
        allowNull: false,
        validate: { notEmpty: true, len: [1, 80] },
        set(value) {
          this.setDataValue('name', typeof value === 'string' ? value.trim() : value);
        },
      },
      email: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: { isEmail: true },
        set(value) {
          this.setDataValue(
            'email',
            typeof value === 'string' ? value.trim().toLowerCase() : value
          );
        },
      },
      // Validated as plain text (min 8), then hashed in the beforeSave hook
      password: {
        type: DataTypes.STRING(255),
        allowNull: false,
        validate: { len: [8, 255] },
      },
      role: {
        type: DataTypes.ENUM('1', '2', '3'),
        allowNull: false,
        defaultValue: 'user',
      },
      resetPasswordToken: {
        type: DataTypes.STRING,
        allowNull: true,
      },
      resetPasswordExpires: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      verificationToken: {
        type: String,
      },
      resetPasswordToken: {
        type: String,
      },
      resetPasswordExpire: {
        type: Date,
        default: Date.now,
      },
      resetOTP: {
        type: String,
      },

      isVerified: {
        type: Boolean,
        default: false,
      },

      createdAt: {
        type: Date,
        default: Date.now,
      },

      //
      phoneNumber: {
        type: String,
      },
    },
    {
      sequelize,
      modelName: 'User',
      tableName: 'users',
      timestamps: true,

      // Equivalent of Mongoose `select: false`
      defaultScope: {
        attributes: { exclude: ['password', 'resetPasswordToken', 'resetPasswordExpires'] },
      },
      scopes: {
        // Use when you need the secret fields, e.g. User.scope('withSecrets').findOne(...)
        withSecrets: { attributes: { include: ['password', 'resetPasswordToken', 'resetPasswordExpires'] } },
      },

      hooks: {
        // Hash the password whenever it changes
        beforeSave: async (user) => {
          if (user.changed('password')) {
            user.password = await bcrypt.hash(user.password, 12);
          }
        },
      },
    }
  );

  return User;
};