

const { Sequelize } = require('sequelize');


const sequelize = new Sequelize(
  'my_database',
  'root',
  'ciphernest123!',
  {
    host: 'localhost',
    dialect: 'mysql',
    logging: false
  }
);

module.exports = sequelize;