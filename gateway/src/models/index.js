// models/index.js
const fs = require('fs');
const path = require('path');
const { Sequelize, DataTypes } = require('sequelize');


// const sequelize = new Sequelize(
//   process.env.DB_NAME,
//   process.env.DB_USER,
//   process.env.DB_PASSWORD,
//   {
//     host: process.env.DB_HOST || 'localhost',
//     port: process.env.DB_PORT || 3306,
//     dialect: 'mysql',
//     logging: process.env.DB_LOGGING === 'true' ? console.log : false,
//     timezone: '+00:00',               // store everything in UTC
//     define: { freezeTableName: true },
//     pool: { max: 20, min: 2, acquire: 30000, idle: 10000 },
//   }
// );

// const db = {};

// // Load every model file in this folder
// fs.readdirSync(__dirname)
//   .filter((f) => f !== 'index.js' && f.endsWith('.js'))
//   .forEach((file) => {
//     const model = require(path.join(__dirname, file))(sequelize, DataTypes);
//     db[model.name] = model;
//   });

// // Wire up associations
// Object.values(db).forEach((model) => {
//   if (typeof model.associate === 'function') model.associate(db);
// });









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
  const modelFiles = fs.readdirSync(__dirname)
    .filter((file) => file.endsWith('.js') && file !== 'index.js' && !file.includes(' copy'))
    .sort();

  for (const file of modelFiles) {
    const defineModel = require(path.join(__dirname, file));
    const model = defineModel(sequelize, DataTypes);
    models[model.name] = model;
  }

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
      console.error('SQL Query:', err.sql);
      console.error('Parameters:', err.parameters);
      console.trace('sequelize.sync() called from:');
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

// db.sequelize = sequelize;
// db.Sequelize = Sequelize;







// module.exports = db;
