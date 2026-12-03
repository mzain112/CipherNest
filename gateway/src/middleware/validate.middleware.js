const { validationResult } = require('express-validator');



module.exports = (req, res, next) => 
{
  const result = validationResult(req);
  if (result.isEmpty()) return next();

  return res.status(422).json({
    status: 'fail',
    message: 'Validation failed.',
    errors: result.array().map((e) => ({ field: e.path, message: e.msg })),
  });
};