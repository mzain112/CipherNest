const SEQUELIZE_VALIDATION = ['SequelizeValidationError', 'SequelizeUniqueConstraintError'];

exports.notFound = (req, res) => {
  res.status(404).json({ status: 'fail', message: `Route not found: ${req.originalUrl}` });
};

exports.errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (SEQUELIZE_VALIDATION.includes(err.name)) {
    const unique = err.name === 'SequelizeUniqueConstraintError';
    const errors = (err.errors || []).map((e) => ({ field: e.path, message: e.message }));
    return res.status(unique ? 409 : 422).json({
      status: 'fail',
      message: unique ? 'This already exists. Use a different value.' : (errors[0]?.message || 'Validation failed.'),
      errors,
    });
  }
  if (err.name === 'SequelizeForeignKeyConstraintError') {
    return res.status(409).json({ status: 'fail', message: 'This item is still in use.' });
  }

  // MySQL rejected a value: unknown enum option, or text longer than the column
  if (['WARN_DATA_TRUNCATED', 'ER_DATA_TOO_LONG'].includes(err.parent?.code)) {
    return res.status(422).json({ status: 'fail', message: 'One of the values is not allowed or is too long.' });
  }

  // err.status covers body-parser errors (malformed JSON = 400, too large = 413)
  const status = err.statusCode || err.status || 500;
  if (status >= 500) console.error('[api]', err);
  res.status(status).json({
    status: status >= 500 ? 'error' : 'fail',
    message: status >= 500 ? 'Something went wrong.' : err.message,
  });
};
