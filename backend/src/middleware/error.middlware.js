exports.notFound = (req, res) => {
  res.status(404).json({ status: 'fail', message: `Route not found: ${req.originalUrl}` });
};

exports.errorHandler = (err, req, res, next) => {
  let status = err.statusCode || 500;
  let message = err.message || 'Something went wrong.';

  if (err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Your session has expired. Please log in again.';
  } else if (err.name === 'JsonWebTokenError') {
    status = 401;
    message = 'Invalid token. Please log in again.';
  } else if (err.code === 11000) {
    status = 409;
    message = 'An account with this email already exists.';
  } else if (!err.isOperational) {
    console.error(err);
    if (process.env.NODE_ENV === 'production') message = 'Something went wrong.';
  }

  res.status(status).json({ status: status >= 500 ? 'error' : 'fail', message });
};