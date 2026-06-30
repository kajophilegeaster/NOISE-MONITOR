/**
 * routes/statsRoutes.js
 * Route des statistiques globales
 */

const express = require('express');
const router  = express.Router();
const { getStats } = require('../controllers/noiseController');

// GET /api/stats
router.get('/', getStats);

module.exports = router;
