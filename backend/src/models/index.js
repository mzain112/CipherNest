const { Sequelize } = require('sequelize');

// ---- 1. Validate config early with a clear message ----
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not defined. Add it to your .env file.');
}

// ---- 2. Create the Sequelize instance ----
let sequelize;
try {
  sequelize = new Sequelize(process.env.DATABASE_URL, {
    logging: false,
    pool: { max: 10, min: 0, acquire: 30000, idle: 10000 },
  });
} catch (err) {
  console.error('Invalid DATABASE_URL or Sequelize config:', err.message);
  throw err;
}

// ---- 3. Load models and set up associations ----
const models = {};
try {
  models.User = require('./User')(sequelize);
  models.RefreshToken = require('./RefreshToken')(sequelize);

  Object.values(models).forEach((model) => {
    if (typeof model.associate === 'function') model.associate(models);
  });
} catch (err) {
  console.error('Failed to initialise models:', err.message);
  throw err;
}

// ---- 4. Connect helper: call this once on server startup ----
const connectDB = async ({ sync = false } = {}) => {
  try {
    await sequelize.authenticate();
    console.log('Database connected.');

    // Dev only. Use migrations in production.
    // if (sync) {
    //   await sequelize.sync({ alter: true });
    //   console.log('Database synced.');
      
    // }
  } catch (err) {
    if (err.name === 'SequelizeConnectionRefusedError') {
      console.error('Database refused the connection. Is the DB server running?');
    } else if (err.name === 'SequelizeAccessDeniedError') {
      console.error('Database access denied. Check the username/password in DATABASE_URL.');
    } else if (err.name === 'SequelizeHostNotFoundError') {
      console.error('Database host not found. Check the host in DATABASE_URL.');
    } else if (err.name === 'SequelizeConnectionTimedOutError') {
      console.error('Database connection timed out.');
    } else {
      console.error('Database connection failed:', err.message);
      console.error('Database connection failed:', err);
      // console.error('SQL Query:', err.sql);
      // console.error('Parameters:', err.parameters);
      // console.trace('sequelize.sync() called from:');
    }
    throw err;
  }
};

// ---- 5. Graceful shutdown helper ----
const closeDB = async () => {
  try {
    await sequelize.close();
    console.log('Database connection closed.');
  } catch (err) {
    console.error('Error while closing the database connection:', err.message);
  }
};

module.exports = { sequelize, connectDB, closeDB, ...models };