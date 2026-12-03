const AppError = require('./AppError');

// Accepts only plain positive integers, so objects/arrays never reach a Sequelize `where`.
exports.parseId = (value, label = 'id') => {
  if (!/^[1-9]\d{0,18}$/.test(String(value))) throw new AppError(`Invalid ${label}.`, 400);
  return String(value);
};

// Copies only the allowed fields that were actually sent (prevents mass assignment).
exports.pick = (body, fields) =>
  Object.fromEntries(fields.filter((f) => body?.[f] !== undefined).map((f) => [f, body[f]]));
