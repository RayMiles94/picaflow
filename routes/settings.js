// routes/settings.js - Settings and push notification routes
const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/settingsController');

// GET /api/settings - Get current settings
router.get('/', ctrl.getSettings);

// PUT /api/settings - Update settings
router.put('/', ctrl.updateSettings);

// GET /api/push/vapid-key - Get VAPID public key
router.get('/push/vapid-key', ctrl.getVapidKey);

// POST /api/push/subscribe - Subscribe to push notifications
router.post('/push/subscribe', ctrl.subscribe);

// POST /api/push/unsubscribe - Unsubscribe from push notifications
router.post('/push/unsubscribe', ctrl.unsubscribe);

module.exports = router;
