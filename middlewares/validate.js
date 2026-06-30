/**
 * middlewares/validate.js
 * Validation et sanitisation des données entrantes ESP32
 */

/**
 * Valide le corps d'une nouvelle mesure de bruit
 * Attendu: { capteur_id, niveau_db, [date_mesure] }
 */
const validateNoiseMeasure = (req, res, next) => {
  const { capteur_id, niveau_db } = req.body;
  const errors = [];

  // --- capteur_id ---
  if (capteur_id === undefined || capteur_id === null) {
    errors.push('capteur_id est requis');
  } else if (!Number.isInteger(Number(capteur_id)) || Number(capteur_id) <= 0) {
    errors.push('capteur_id doit être un entier positif');
  }

  // --- niveau_db ---
  if (niveau_db === undefined || niveau_db === null) {
    errors.push('niveau_db est requis');
  } else {
    const db = parseFloat(niveau_db);
    if (isNaN(db)) {
      errors.push('niveau_db doit être un nombre');
    } else if (db < 0 || db > 194) {
      errors.push('niveau_db doit être compris entre 0 et 194 dB');
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: 'Données invalides',
      errors,
    });
  }

  // Normalisation
  req.body.capteur_id = parseInt(capteur_id);
  req.body.niveau_db  = parseFloat(parseFloat(niveau_db).toFixed(2));

  next();
};

/**
 * Valide les paramètres de pagination (query string)
 */
const validatePagination = (req, res, next) => {
  const limit  = parseInt(req.query.limit)  || 50;
  const offset = parseInt(req.query.offset) || 0;

  if (limit < 1 || limit > 500) {
    return res.status(400).json({ success: false, message: 'limit doit être entre 1 et 500' });
  }
  if (offset < 0) {
    return res.status(400).json({ success: false, message: 'offset doit être >= 0' });
  }

  req.pagination = { limit, offset };
  next();
};

module.exports = { validateNoiseMeasure, validatePagination };
