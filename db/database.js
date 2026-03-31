// db/database.js - SQLite database using sql.js (pure JS, no native bindings needed)
const path = require('path');
const fs = require('fs');

let db = null;
let SQL = null;
const DB_PATH = path.join(__dirname, 'picaflow.db');

/**
 * Initialize the database and create tables if they don't exist
 */
async function initDatabase() {
  if (db) return db;

  // Dynamically import sql.js
  SQL = await require('sql.js')();

  // Load existing DB from disk if it exists
  if (fs.existsSync(DB_PATH)) {
    const fileBuffer = fs.readFileSync(DB_PATH);
    db = new SQL.Database(fileBuffer);
  } else {
    db = new SQL.Database();
  }

  // Create tables
  db.run(`
    CREATE TABLE IF NOT EXISTS image_cache (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      picsum_id TEXT UNIQUE NOT NULL,
      url TEXT NOT NULL,
      thumb_url TEXT NOT NULL,
      title TEXT,
      author TEXT,
      width INTEGER,
      height INTEGER,
      cached_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      endpoint TEXT UNIQUE NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      active INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Insert default settings if not present
  db.run(`
    INSERT OR IGNORE INTO settings (key, value) VALUES
    ('notifications_enabled', 'false'),
    ('notification_interval', '60000'),
    ('gallery_columns', '4'),
    ('theme', 'dark')
  `);

  persistDB();
  console.log('✅ Database initialized');
  return db;
}

/** Persist in-memory DB to disk */
function persistDB() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

/** Run a query and return all results as array of objects */
function all(sql, params = []) {
  if (!db) throw new Error('DB not initialized');
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

/** Run a query and return first result as object */
function get(sql, params = []) {
  const rows = all(sql, params);
  return rows[0] || null;
}

/** Execute a write query */
function run(sql, params = []) {
  if (!db) throw new Error('DB not initialized');
  db.run(sql, params);
  persistDB();
}

module.exports = { initDatabase, all, get, run };
