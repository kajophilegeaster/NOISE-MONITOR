/**
 * routes/noiseRoutes.js
 * Routes API pour les mesures de bruit
 */

const express  = require('express');
const router   = express.Router();
const ctrl     = require('../controllers/noiseController');
const { validateNoiseMeasure, validatePagination } = require('../middlewares/validate');

// POST   /api/noise           – Nouvelle mesure (ESP32)
router.post('/',              validateNoiseMeasure, ctrl.createMeasure);

// GET    /api/noise           – Liste paginée
router.get('/',               validatePagination,   ctrl.getMeasures);

// GET    /api/noise/latest    – Dernière mesure / capteur
router.get('/latest',                               ctrl.getLatest);

// GET    /api/noise/history/:capteur_id
router.get('/history/:capteur_id',                  ctrl.getHistory);

module.exports = router;
