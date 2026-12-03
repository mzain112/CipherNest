// utils/AppError.js  (use your existing one if you already have it)
module.exports = class AppError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
  }
};
  