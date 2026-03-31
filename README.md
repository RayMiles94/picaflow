# 📸 PicaFlow — Picasa-Style PWA Photo Gallery

A full-stack Progressive Web App built with Node.js, Express, jQuery, Bootstrap, Handlebars, and SQLite (sql.js).




![GitHub Stats](https://github-readme-stats-fast.vercel.app/api/pin/?username=RayMiles94&repo=picaflow)
---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the server
npm start

# 3. Open your browser
open http://localhost:3000
```

---

## 🏗 Project Structure

```
picaflow/
├── server.js                 # Express entry point + notification scheduler
├── .env                      # Environment variables (VAPID keys, port, etc.)
├── package.json
│
├── controllers/
│   ├── imagesController.js   # Image fetching from Lorem Picsum + DB cache
│   └── settingsController.js # Settings CRUD + push subscription management
│
├── routes/
│   ├── images.js             # GET /api/images, /api/images/random, /api/images/:id
│   └── settings.js           # GET/PUT /api/settings, POST /api/push/subscribe|unsubscribe
│
├── db/
│   └── database.js           # sql.js SQLite wrapper (no native compile needed)
│
└── public/
    ├── manifest.json         # PWA manifest
    ├── service-worker.js     # Offline caching + push notification handler
    ├── css/app.css           # Dark editorial styles
    ├── js/
    │   ├── app.js            # jQuery gallery logic + Handlebars rendering
    │   └── pwa.js            # SW registration, install prompt, push subscription
    └── icons/                # PWA icons (72–512px)
```

---

## 🌐 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/images?page=1&limit=20` | Paginated gallery images |
| GET | `/api/images/random` | One random image |
| GET | `/api/images/:id` | Single image info |
| GET | `/api/settings` | Get all app settings |
| PUT | `/api/settings` | Update settings (JSON body) |
| GET | `/api/settings/push/vapid-key` | Get VAPID public key |
| POST | `/api/settings/push/subscribe` | Save push subscription |
| POST | `/api/settings/push/unsubscribe` | Remove push subscription |

---

## ✨ Features

### Gallery
- Responsive grid (2/3/4 columns) with smooth stagger animations
- Click any card to open the lightbox with full-res image
- Keyboard navigation (← →) in lightbox
- Refresh gallery button with spin animation
- Random photo button
- Lazy image loading for performance

### PWA
- **Installable** on desktop and mobile (Add to Home Screen)
- **Offline support** via Service Worker with smart caching:
  - Static assets: Cache First
  - API responses: Network First → Cache fallback
  - Picsum images: Cache First → SVG placeholder fallback
- **Push notifications** every 60 seconds with a new photo

### Database (sql.js SQLite)
- Image metadata cache (URL, title, author)
- User settings (notifications, theme, columns)
- Push subscriptions (endpoint, keys, active status)

---

## 🔔 Push Notifications

Push notifications are sent every **60 seconds** to all active subscribers.

- Users are gently prompted to enable on first visit
- VAPID keys are auto-generated in `.env`
- Clicking a notification opens/focuses the app

To regenerate VAPID keys:
```bash
node -e "const wp=require('web-push'); const k=wp.generateVAPIDKeys(); console.log(k)"
```
Then update `.env` with the new keys.

---

## 🖼 Image Source

Uses **Lorem Picsum** (`https://picsum.photos`) — **no API key required**.
- `GET https://picsum.photos/v2/list?page=1&limit=20` — paginated list
- `GET https://picsum.photos/id/{id}/800/600` — sized image
- `GET https://picsum.photos/id/{id}/info` — metadata

---

## ⚙️ Environment Variables (.env)

```
PORT=3000
VAPID_PUBLIC_KEY=your_public_key
VAPID_PRIVATE_KEY=your_private_key
VAPID_EMAIL=mailto:admin@yourapp.com
PICSUM_API=https://picsum.photos
```

---

## 📦 Dependencies

| Package | Purpose |
|---------|---------|
| express | Web server |
| express-handlebars | Server-side templating |
| sql.js | SQLite (pure JS, no native compile) |
| node-fetch@2 | HTTP requests to Picsum API |
| web-push | VAPID push notification sending |
| dotenv | Environment variable loading |
| cors | Cross-origin resource sharing |

**Frontend CDN** (no bundler needed):
- Bootstrap 5.3 (CSS + JS)
- jQuery 3.7
- Handlebars 4.7 (client-side)
- Bootstrap Icons
