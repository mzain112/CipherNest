// Mounted behind protect + requireTenant
const router = require('express').Router();
const ctrl = require('../controllers/clientadmin.controller');

router.get('/overview', ctrl.overview);
router.get('/activity', ctrl.activity);
router.route('/settings').get(ctrl.getSettings).patch(ctrl.updateSettings);

router.route('/services').get(ctrl.listServices).post(ctrl.createService);
router.route('/services/:id').patch(ctrl.updateService).delete(ctrl.deleteService);

router.route('/routes').get(ctrl.listRoutes).post(ctrl.createRoute);
router.route('/routes/:id').patch(ctrl.updateRoute).delete(ctrl.deleteRoute);

router.route('/policies').get(ctrl.listPolicies).post(ctrl.createPolicy);
router.route('/policies/:id').patch(ctrl.updatePolicy).delete(ctrl.deletePolicy);

router.route('/consumers').get(ctrl.listConsumers).post(ctrl.createConsumer);
router.patch('/consumers/:id', ctrl.updateConsumer);
router.post('/consumers/:id/keys', ctrl.createKey);
router.delete('/keys/:id', ctrl.revokeKey);

module.exports = router;
