/**
 * models/NoiseModel.js
 * Couche d'accès aux données (DAL) – mesures_bruit
 */

const db = require('../config/database');

class NoiseModel {
  /**
   * Insère une nouvelle mesure en base
   * @param {number} capteur_id
   * @param {number} niveau_db
   * @returns {object} résultat MySQL
   */
  static async insert(capteur_id, niveau_db) {
    const [result] = await db.execute(
      'INSERT INTO mesures_bruit (capteur_id, niveau_db) VALUES (?, ?)',
      [capteur_id, niveau_db]
    );
    return result;
  }

  /**
   * Récupère toutes les mesures avec pagination et filtre optionnel par capteur
   */
  static async findAll({ limit = 50, offset = 0, capteur_id = null } = {}) {
    let sql = `
      SELECT m.id, m.capteur_id, c.nom AS capteur_nom, c.localisation,
             m.niveau_db, m.date_mesure
      FROM mesures_bruit m
      JOIN capteurs c ON c.id = m.capteur_id
    `;
    const params = [];

    if (capteur_id) {
      sql += ' WHERE m.capteur_id = ?';
      params.push(capteur_id);
    }

    sql += ' ORDER BY m.date_mesure DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [rows] = await db.execute(sql, params);
    return rows;
  }

  /**
   * Dernière mesure de chaque capteur actif
   */
  static async findLatest() {
    const [rows] = await db.execute(`
      SELECT m.id, m.capteur_id, c.nom, c.localisation,
             c.latitude, c.longitude, c.statut,
             m.niveau_db, m.date_mesure
      FROM mesures_bruit m
      JOIN capteurs c ON c.id = m.capteur_id
      WHERE m.id = (
        SELECT MAX(m2.id)
        FROM mesures_bruit m2
        WHERE m2.capteur_id = m.capteur_id
      )
      ORDER BY m.niveau_db DESC
    `);
    return rows;
  }

  /**
   * Historique des N dernières minutes pour un capteur (pour graphiques)
   */
  static async findHistory(capteur_id, minutes = 60) {
    const [rows] = await db.execute(`
      SELECT niveau_db, date_mesure
      FROM mesures_bruit
      WHERE capteur_id = ?
        AND date_mesure >= NOW() - INTERVAL ? MINUTE
      ORDER BY date_mesure ASC
    `, [capteur_id, minutes]);
    return rows;
  }

  /**
   * Statistiques globales
   */
  static async getStats() {
    const [[stats]] = await db.execute(`
      SELECT
        COUNT(DISTINCT m.capteur_id)                         AS capteurs_actifs,
        ROUND(AVG(m.niveau_db), 2)                           AS niveau_moyen,
        ROUND(MAX(m.niveau_db), 2)                           AS niveau_max,
        COUNT(CASE WHEN m.niveau_db > ? THEN 1 END)          AS mesures_en_alerte
      FROM mesures_bruit m
      JOIN capteurs c ON c.id = m.capteur_id AND c.statut = 'actif'
      WHERE m.date_mesure >= NOW() - INTERVAL 24 HOUR
    `, [process.env.ALERT_THRESHOLD || 80]);
    return stats;
  }
}

module.exports = NoiseModel;
