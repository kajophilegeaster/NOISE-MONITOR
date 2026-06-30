/**
 * controllers/noiseController.js
 * Contrôleur REST pour les mesures de bruit
 */

const NoiseModel   = require('../models/NoiseModel');
const CapteurModel = require('../models/CapteurModel');
const { checkAndCreateAlert } = require('../services/alertService');

/**
 * POST /api/noise
 * Reçoit une mesure depuis un ESP32
 */
const createMeasure = async (req, res, next) => {
  try {
    const { capteur_id, niveau_db } = req.body;

    // Vérifier que le capteur existe
    const capteur = await CapteurModel.findById(capteur_id);
    if (!capteur) {
      return res.status(404).json({
        success: false,
        message: `Capteur #${capteur_id} introuvable`,
      });
    }

    // Enregistrer la mesure
    const result = await NoiseModel.insert(capteur_id, niveau_db);

    const mesure = {
      id:          result.insertId,
      capteur_id,
      capteur_nom: capteur.nom,
      localisation: capteur.localisation,
      niveau_db,
      date_mesure: new Date().toISOString(),
    };

    // Diffuser en temps réel via Socket.IO (injecté dans req.app)
    const io = req.app.get('io');
    if (io) {
      io.emit('nouvelle_mesure', mesure);
    }

    // Vérifier le seuil et créer une alerte si nécessaire
    await checkAndCreateAlert(capteur_id, niveau_db, io);

    return res.status(201).json({
      success: true,
      message: 'Mesure enregistrée avec succès',
      data: mesure,
    });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/noise
 * Liste paginée des mesures
 */
const getMeasures = async (req, res, next) => {
  try {
    const { limit, offset } = req.pagination;
    const capteur_id = req.query.capteur_id ? parseInt(req.query.capteur_id) : null;

    const mesures = await NoiseModel.findAll({ limit, offset, capteur_id });

    return res.json({ success: true, count: mesures.length, data: mesures });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/noise/latest
 * Dernière mesure par capteur (pour carte Leaflet)
 */
const getLatest = async (req, res, next) => {
  try {
    const data = await NoiseModel.findLatest();
    return res.json({ success: true, count: data.length, data });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/noise/history/:capteur_id
 * Historique pour graphique temps réel
 */
const getHistory = async (req, res, next) => {
  try {
    const capteur_id = parseInt(req.params.capteur_id);
    const minutes    = parseInt(req.query.minutes) || 60;

    const data = await NoiseModel.findHistory(capteur_id, minutes);
    return res.json({ success: true, count: data.length, data });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/stats
 * Statistiques globales du dashboard
 */
const getStats = async (req, res, next) => {
  try {
    const stats = await NoiseModel.getStats();
    return res.json({ success: true, data: stats });
  } catch (err) {
    next(err);
  }
};

module.exports = { createMeasure, getMeasures, getLatest, getHistory, getStats };
