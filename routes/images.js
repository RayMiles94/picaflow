// routes/images.js - Image API routes
const express = require('express');
const router = express.Router();
const { getImages, getRandomImage, getImageById } = require('../controllers/imagesController');

// GET /api/images - Fetch paginated gallery images
router.get('/', getImages);

// GET /api/images/random - Fetch one random image
router.get('/random', getRandomImage);

// GET /api/images/:id - Fetch specific image info
router.get('/:id', getImageById);

module.exports = router;
