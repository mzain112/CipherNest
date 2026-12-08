// npm run setup -- you@example.com "Your Name"
// Safe to run again: adds missing tables/columns and the super admin, never deletes data.
// Without an email it only updates the database.
require('dotenv').config();
const { DataTypes } = require('sequelize');
const db = require('../src/models');
const { randomToken } = require('../src/utils/tokens');
const { createInviteLink } = require('../src/utils/invite');

(async () => {
  const [email, name = 'Super Admin'] = process.argv.slice(2);

  // Tables the models need that may not exist yet (sync without `alter` only creates)
  for (const model of [db.UserToken, db.LoginAttempt, db.IpBlocklist]) await model.sync();

  // Leftover column from the old User model. It is NOT NULL without a default, so it blocks every new user.
  const qi = db.sequelize.getQueryInterface();
  const { password } = await qi.describeTable('users');
  if (password && !password.allowNull) {
    await qi.changeColumn('users', 'password', { type: DataTypes.STRING(255), allowNull: true });
    console.log('users.password is now optional (passwords are stored in users.passwordHash).');
  }

  const organizations = await qi.describeTable('organizations');
  if (!organizations.allowedOrigins) {
    await qi.addColumn('organizations', 'allowedOrigins', { type: DataTypes.JSON, allowNull: true });
    console.log('Added organizations.allowedOrigins.');
  }

  const requestLogs = await qi.describeTable('request_logs');
  if (!requestLogs.errorDetail) {
    await qi.addColumn('request_logs', 'errorDetail', { type: DataTypes.STRING(500), allowNull: true });
    console.log('Added request_logs.errorDetail.');
  }

  console.log('Database is up to date.');
  if (!email) return console.log('To create a super admin: npm run setup -- you@example.com "Your Name"');

  let user = await db.User.findOne({ where: { email: email.trim().toLowerCase() } });
  if (user && !user.isSuperAdmin()) throw new Error('This email belongs to a user who is not a super admin.');
  user ||= await db.User.create({ name, email, password: randomToken(), platformRole: 'SUPER_ADMIN' });

  console.log(`\nSuper admin: ${user.email}\nOpen this link to choose your password (valid for 72 hours):\n\n${await createInviteLink(user.id)}\n`);
})()
  .catch((e) => { console.error('Setup failed:', e.message); process.exitCode = 1; })
  .finally(() => db.sequelize.close());
