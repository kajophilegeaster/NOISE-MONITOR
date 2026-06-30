/**
 * models/AlertModel.js
 * Couche d'accès aux données (DAL) – alertes
 */

const db = require('../config/database');

class AlertModel {
  /**
   * Crée une nouvelle alerte
   */
  static async create(capteur_id, niveau_db, seuil) {
    const [result] = await db.execute(
      'INSERT INTO alertes (capteur_id, niveau_db, seuil) VALUES (?, ?, ?)',
      [capteur_id, niveau_db, seuil]
    );
    return result;
  }

  /**
   * Liste des alertes avec infos capteur
   */
  static async findAll({ limit = 50, statut = null } = {}) {
    let sql = `
      SELECT a.id, a.capteur_id, c.nom AS capteur_nom, c.localisation,
             a.niveau_db, a.seuil, a.statut, a.date_alerte
      FROM alertes a
      JOIN capteurs c ON c.id = a.capteur_id
    `;
    const params = [];

    if (statut) {
      sql += ' WHERE a.statut = ?';
      params.push(statut);
    }

    sql += ' ORDER BY a.date_alerte DESC LIMIT ?';
    params.push(limit);

    const [rows] = await db.execute(sql, params);
    return rows;
  }

  /**
   * Met à jour le statut d'une alerte
   */
  static async updateStatus(id, statut) {
    const [result] = await db.execute(
      "UPDATE alertes SET statut = ? WHERE id = ?",
      [statut, id]
    );
    return result;
  }

  /**
   * Compte les alertes actives
   */
  static async countActive() {
    const [[row]] = await db.execute(
      "SELECT COUNT(*) AS total FROM alertes WHERE statut = 'active'"
    );
    return row.total;
  }
}

module.exports = AlertModel;
