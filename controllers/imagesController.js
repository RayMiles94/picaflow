// controllers/imagesController.js - Handles all image-related operations
const fetch = require('node-fetch');
const db = require('../db/database');

const PICSUM_API = process.env.PICSUM_API || 'https://picsum.photos';

/**
 * Fetch a list of images from Lorem Picsum API
 * GET /api/images?page=1&limit=20
 */
async function getImages(req, res) {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  try {

    // Try to fetch fresh data from Picsum
    const response = await fetch(
      `${PICSUM_API}/v2/list?page=${page}&limit=${limit}`,
      { timeout: 5000 }
    );

    if (!response.ok) throw new Error(`Picsum API error: ${response.status}`);

    const images = await response.json();

    // Cache images in database
    for (const img of images) {
      const url = `${PICSUM_API}/id/${img.id}/800/600`;
      const thumbUrl = `${PICSUM_API}/id/${img.id}/400/300`;
      db.run(
        `INSERT OR REPLACE INTO image_cache
         (picsum_id, url, thumb_url, title, author, width, height)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [String(img.id), url, thumbUrl, `Photo #${img.id}`, img.author, img.width, img.height]
      );
    }

    // Shape the response data
    const shaped = images.map(img => ({
      id: img.id,
      url: `${PICSUM_API}/id/${img.id}/800/600`,
      thumbUrl: `${PICSUM_API}/id/${img.id}/400/300`,
      title: `Photo #${img.id}`,
      author: img.author,
      width: img.width,
      height: img.height,
      downloadUrl: img.download_url
    }));

    res.json({ success: true, images: shaped, page, total: shaped.length });
  } catch (err) {
    console.error('Error fetching images:', err.message);

    // Fallback: serve from cache
    const cached = db.all('SELECT * FROM image_cache LIMIT ? OFFSET ?', [20, (page - 1) * 20]);
    if (cached.length > 0) {
      const shaped = cached.map(img => ({
        id: img.picsum_id,
        url: img.url,
        thumbUrl: img.thumb_url,
        title: img.title,
        author: img.author,
        fromCache: true
      }));
      return res.json({ success: true, images: shaped, page, fromCache: true });
    }

    res.status(503).json({ success: false, error: 'Image service unavailable', message: err.message });
  }
}

/**
 * Fetch a single random image from Picsum
 * GET /api/images/random
 */
async function getRandomImage(req, res) {
  try {
    // Get a random ID between 1 and 1000
    const randomId = Math.floor(Math.random() * 1000) + 1;

    // Fetch image info from Picsum
    const infoResp = await fetch(`${PICSUM_API}/id/${randomId}/info`, { timeout: 5000 });
    if (!infoResp.ok) throw new Error('Could not fetch image info');

    const info = await infoResp.json();

    const image = {
      id: info.id,
      url: `${PICSUM_API}/id/${info.id}/800/600`,
      thumbUrl: `${PICSUM_API}/id/${info.id}/400/300`,
      title: `Photo #${info.id}`,
      author: info.author,
      width: info.width,
      height: info.height
    };

    res.json({ success: true, image });
  } catch (err) {
    console.error('Error fetching random image:', err.message);

    // Fallback: grab a random one from cache
    const cached = db.get('SELECT * FROM image_cache ORDER BY RANDOM() LIMIT 1');
    if (cached) {
      return res.json({
        success: true,
        image: {
          id: cached.picsum_id,
          url: cached.url,
          thumbUrl: cached.thumb_url,
          title: cached.title,
          author: cached.author,
          fromCache: true
        }
      });
    }

    res.status(503).json({ success: false, error: 'Could not fetch random image' });
  }
}

/**
 * Get a single image by its Picsum ID
 * GET /api/images/:id
 */
async function getImageById(req, res) {
  const { id } = req.params;
  try {
    const infoResp = await fetch(`${PICSUM_API}/id/${id}/info`, { timeout: 5000 });
    if (!infoResp.ok) throw new Error('Image not found');
    const info = await infoResp.json();

    res.json({
      success: true,
      image: {
        id: info.id,
        url: `${PICSUM_API}/id/${info.id}/1200/900`,
        thumbUrl: `${PICSUM_API}/id/${info.id}/400/300`,
        title: `Photo #${info.id}`,
        author: info.author,
        width: info.width,
        height: info.height
      }
    });
  } catch (err) {
    // Try cache
    const cached = db.get('SELECT * FROM image_cache WHERE picsum_id = ?', [id]);
    if (cached) {
      return res.json({ success: true, image: { id: cached.picsum_id, url: cached.url, title: cached.title, author: cached.author } });
    }
    res.status(404).json({ success: false, error: 'Image not found' });
  }
}

module.exports = { getImages, getRandomImage, getImageById };
