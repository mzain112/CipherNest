// Admin API, mounted at /api. Everything here is OUR management traffic, not customer traffic.
const express = require('express');
const cookieParser = require('cookie-parser');
const helmet = require('helmet');
const { protect, requireSuperAdmin, requireTenant } = require('../middleware/auth.middleware');
const { notFound, errorHandler } = require('../middleware/error.middlware');

const router = express.Router();
router.use(helmet());
router.use(express.json({ limit: '50kb' }));
router.use(cookieParser());

router.use('/auth', require('./auth.routes'));
router.use('/superadmin', protect, requireSuperAdmin, require('./superadmin.routes'));
router.use('/clientadmin', protect, requireTenant, require('./clientadmin.routes'));

router.use(notFound);
router.use(errorHandler);

module.exports = router;
