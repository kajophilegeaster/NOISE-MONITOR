/**
 * routes/alertRoutes.js
 * Routes API pour les alertes
 */

const express = require('express');
const router  = express.Router();
const ctrl    = require('../controllers/alertController');

// GET   /api/alerts        – Liste des alertes
router.get('/',       ctrl.getAlerts);

// PATCH /api/alerts/:id   – Mise à jour statut
router.patch('/:id',  ctrl.updateAlert);

module.exports = router;
