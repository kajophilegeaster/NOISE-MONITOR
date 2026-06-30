/**
 * services/alertService.js
 * Logique métier : génération automatique d'alertes
 */

const AlertModel = require('../models/AlertModel');

const THRESHOLD = parseFloat(process.env.ALERT_THRESHOLD) || 80;

/**
 * Analyse une mesure et crée une alerte si nécessaire
 * @param {number} capteur_id
 * @param {number} niveau_db
 * @param {object} io - instance Socket.IO pour broadcast
 * @returns {object|null} alerte créée ou null
 */
const checkAndCreateAlert = async (capteur_id, niveau_db, io = null) => {
  if (niveau_db <= THRESHOLD) return null;

  try {
    const result = await AlertModel.create(capteur_id, niveau_db, THRESHOLD);

    const alert = {
      id:          result.insertId,
      capteur_id,
      niveau_db,
      seuil:       THRESHOLD,
      statut:      'active',
      date_alerte: new Date().toISOString(),
    };

    console.warn(
      `⚠️  ALERTE – Capteur #${capteur_id} : ${niveau_db} dB (seuil : ${THRESHOLD} dB)`
    );

    // Diffuser l'alerte en temps réel via Socket.IO
    if (io) {
      io.emit('nouvelle_alerte', alert);
    }

    return alert;
  } catch (err) {
    console.error('Erreur lors de la création d\'alerte :', err.message);
    return null;
  }
};

module.exports = { checkAndCreateAlert, THRESHOLD };
