

const { Sequelize } = require('sequelize');


const sequelize = new Sequelize(
  'ciphern',
  'root',
  'ciphernest123!',
  {
    host: 'localhost',
    dialect: 'mysql',
    logging: console.log,
    alter: true,
  }
);

module.exports = sequelize;