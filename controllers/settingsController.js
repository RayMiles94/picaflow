// controllers/settingsController.js - Manage app settings and push subscriptions
const webpush = require('web-push');
const db = require('../db/database');

// Configure web-push with VAPID keys
webpush.setVapidDetails(
  process.env.VAPID_EMAIL || 'mailto:admin@picaflow.app',
  process.env.VAPID_PUBLIC_KEY,
  process.env.VAPID_PRIVATE_KEY
);

/**
 * GET /api/settings - Get all settings
 */
function getSettings(req, res) {
  try {
    const rows = db.all('SELECT key, value FROM settings');
    const settings = {};
    rows.forEach(r => { settings[r.key] = r.value; });
    res.json({ success: true, settings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * PUT /api/settings - Update settings
 */
function updateSettings(req, res) {
  try {
    const updates = req.body;
    for (const [key, value] of Object.entries(updates)) {
      db.run(
        `INSERT OR REPLACE INTO settings (key, value, updated_at)
         VALUES (?, ?, CURRENT_TIMESTAMP)`,
        [key, String(value)]
      );
    }
    res.json({ success: true, message: 'Settings updated' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/push/subscribe - Save a push subscription
 */
function subscribe(req, res) {
  try {
    const subscription = req.body;
    if (!subscription || !subscription.endpoint) {
      return res.status(400).json({ success: false, error: 'Invalid subscription' });
    }

    db.run(
      `INSERT OR REPLACE INTO push_subscriptions (endpoint, p256dh, auth, active)
       VALUES (?, ?, ?, 1)`,
      [
        subscription.endpoint,
        subscription.keys?.p256dh || '',
        subscription.keys?.auth || ''
      ]
    );

    // Enable notifications setting
    db.run(`INSERT OR REPLACE INTO settings (key, value) VALUES ('notifications_enabled', 'true')`);

    res.json({ success: true, message: 'Subscription saved' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/push/unsubscribe - Remove a push subscription
 */
function unsubscribe(req, res) {
  try {
    const { endpoint } = req.body;
    db.run('UPDATE push_subscriptions SET active = 0 WHERE endpoint = ?', [endpoint]);
    db.run(`INSERT OR REPLACE INTO settings (key, value) VALUES ('notifications_enabled', 'false')`);
    res.json({ success: true, message: 'Unsubscribed' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * Send push notification to all active subscribers
 */
async function sendPushToAll(payload) {
  const subs = db.all('SELECT * FROM push_subscriptions WHERE active = 1');
  const results = [];

  for (const sub of subs) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: { p256dh: sub.p256dh, auth: sub.auth }
        },
        JSON.stringify(payload)
      );
      results.push({ endpoint: sub.endpoint, success: true });
    } catch (err) {
      console.error(`Push failed for ${sub.endpoint.slice(0, 30)}:`, err.message);
      // Mark as inactive if subscription is gone (410 = subscription expired)
      if (err.statusCode === 410) {
        db.run('UPDATE push_subscriptions SET active = 0 WHERE endpoint = ?', [sub.endpoint]);
      }
      results.push({ endpoint: sub.endpoint, success: false, error: err.message });
    }
  }

  return results;
}

/**
 * GET /api/push/vapid-key - Return public VAPID key to client
 */
function getVapidKey(req, res) {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY });
}

module.exports = { getSettings, updateSettings, subscribe, unsubscribe, sendPushToAll, getVapidKey };
