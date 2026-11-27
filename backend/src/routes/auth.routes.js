const router = require('express').Router();
const rateLimit = require('express-rate-limit');

const ctrl = require('../controllers/auth.controller');
const { protect } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const rules = require('../validators/auth.validators');


const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: 'fail', message: 'Too many attempts. Try again in 15 minutes.' },
});

router.post('/register', 
    authLimiter, 
    rules.registerRules, 
    validate, 
    ctrl.register);
    
router.post('/login', authLimiter, rules.loginRules, validate, ctrl.login);

router.post('/refresh', ctrl.refresh);
router.post('/logout', ctrl.logout);
router.post('/superadmin', ctrl.superadmin);
routerx.post()
router.post('/report-issue', authLimiter, rules.reportIssueRules, validate, ctrl.reportIssue);

router.post('/resend-verification', authLimiter, rules.resendVerificationRules, validate, ctrl.resendVerification);
router.post('/verify-email', authLimiter, rules.verifyEmailRules, validate, ctrl.verifyEmail);
router.post('/change-password', authLimiter, rules.changePasswordRules, validate, ctrl.changePassword);
router.post('/delete-account', authLimiter, rules.deleteAccountRules, validate, ctrl.deleteAccount);



router.post('/forgot-password', authLimiter, rules.forgotRules, validate, ctrl.forgotPassword);
router.post('/reset-password', authLimiter, rules.resetRules, validate, ctrl.resetPassword);

// Protected
router.get('/me', protect, ctrl.me);
router.post('/logout-all', protect, ctrl.logoutAll);

module.exports = router;