// server.js - PicaFlow Express server entry point
require('dotenv').config();

const express = require('express');
const path = require('path');
const { engine } = require('express-handlebars');
const cors = require('cors');
const fetch = require('node-fetch');
const { initDatabase } = require('./db/database');
const { sendPushToAll } = require('./controllers/settingsController');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── Handlebars Template Engine ───────────────────────────────────────────────
app.engine('hbs', engine({
  extname: '.hbs',
  defaultLayout: 'main',
  layoutsDir: path.join(__dirname, 'views/layouts'),
  partialsDir: path.join(__dirname, 'views/partials'),
  helpers: {
    json: (ctx) => JSON.stringify(ctx),
    eq: (a, b) => a === b
  }
}));
app.set('view engine', 'hbs');
app.set('views', path.join(__dirname, 'views'));

// ─── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/images', require('./routes/images'));
app.use('/api/settings', require('./routes/settings'));

// Serve the main SPA page
app.get('/', (req, res) => {
  res.render('index', {
    title: 'PicaFlow — Discover Beautiful Photos',
    vapidKey: process.env.VAPID_PUBLIC_KEY
  });
});

// ─── Scheduled Notification Job (every 60 seconds) ────────────────────────────
function startNotificationJob() {
  setInterval(async () => {
    try {
      const db = require('./db/database');
      const notifSetting = db.get("SELECT value FROM settings WHERE key = 'notifications_enabled'");

      // Only fire if notifications are enabled
      if (!notifSetting || notifSetting.value !== 'true') return;

      // Fetch a random image
      const randomId = Math.floor(Math.random() * 1000) + 1;
      const infoResp = await fetch(`${process.env.PICSUM_API}/id/${randomId}/info`, { timeout: 5000 });
      if (!infoResp.ok) return;

      const info = await infoResp.json();

      const payload = {
        title: '📸 New Photo for You!',
        body: `Discover "${info.author}" — Photo #${info.id}`,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-96.png',
        image: `${process.env.PICSUM_API}/id/${info.id}/400/200`,
        data: {
          url: '/',
          imageId: info.id
        },
        tag: 'picaflow-notification',
        renotify: true
      };

      const results = await sendPushToAll(payload);
      if (results.length > 0) {
        console.log(`🔔 Sent push notifications to ${results.filter(r => r.success).length} subscribers`);
      }
    } catch (err) {
      console.error('Notification job error:', err.message);
    }
  }, 60 * 1000); // Every 60 seconds
}

// ─── Start Server ──────────────────────────────────────────────────────────────
async function start() {
  await initDatabase();
  startNotificationJob();

  app.listen(PORT, () => {
    console.log(`🚀 PicaFlow running at http://localhost:${PORT}`);
    console.log(`📷 Using Lorem Picsum API (no auth required)`);
    console.log(`🔔 Push notification job started (60s interval)`);
  });
}

start().catch(console.error);
