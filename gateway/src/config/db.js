

const { Sequelize } = require('sequelize');


const sequelize = new Sequelize(
  'ciphernest',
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