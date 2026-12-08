// Mounted behind protect + requireSuperAdmin
const router = require('express').Router();
const ctrl = require('../controllers/superadmin.controller');

router.get('/activity', ctrl.activity);
router.get('/organizations', ctrl.listOrganizations);
router.post('/organizations', ctrl.createOrganization);
router.patch('/organizations/:id', ctrl.updateOrganization);
router.delete('/organizations/:id', ctrl.deleteOrganization);
router.post('/organizations/:id/endpoints', ctrl.addEndpoints);
router.post('/organizations/:id/admins', ctrl.addAdmin);
router.post('/organizations/:id/admins/:userId/invite', ctrl.reinviteAdmin);

module.exports = router;
