/**
 * controllers/alertController.js
 * Contrôleur REST pour la gestion des alertes
 */

const AlertModel = require('../models/AlertModel');

/**
 * GET /api/alerts
 * Liste des alertes (filtre optionnel par statut)
 */
const getAlerts = async (req, res, next) => {
  try {
    const limit  = parseInt(req.query.limit)  || 50;
    const statut = req.query.statut || null;

    const alertes = await AlertModel.findAll({ limit, statut });
    return res.json({ success: true, count: alertes.length, data: alertes });
  } catch (err) {
    next(err);
  }
};

/**
 * PATCH /api/alerts/:id
 * Acquitter ou résoudre une alerte
 */
const updateAlert = async (req, res, next) => {
  try {
    const id     = parseInt(req.params.id);
    const statut = req.body.statut;

    const validStatuts = ['active', 'acquittee', 'resolue'];
    if (!validStatuts.includes(statut)) {
      return res.status(400).json({
        success: false,
        message: `statut invalide. Valeurs acceptées : ${validStatuts.join(', ')}`,
      });
    }

    const result = await AlertModel.updateStatus(id, statut);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Alerte introuvable' });
    }

    return res.json({ success: true, message: `Alerte #${id} mise à jour : ${statut}` });
  } catch (err) {
    next(err);
  }
};

module.exports = { getAlerts, updateAlert };
