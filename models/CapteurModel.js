/**
 * models/CapteurModel.js
 * Couche d'accès aux données (DAL) – capteurs
 */

const db = require('../config/database');

class CapteurModel {
  static async findAll() {
    const [rows] = await db.execute(
      'SELECT * FROM capteurs ORDER BY date_creation DESC'
    );
    return rows;
  }

  static async findById(id) {
    const [[row]] = await db.execute(
      'SELECT * FROM capteurs WHERE id = ?', [id]
    );
    return row || null;
  }

  static async countActive() {
    const [[row]] = await db.execute(
      "SELECT COUNT(*) AS total FROM capteurs WHERE statut = 'actif'"
    );
    return row.total;
  }
}

module.exports = CapteurModel;
