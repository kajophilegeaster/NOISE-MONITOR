-- ============================================================
--  NOISE MONITOR – Schéma de base de données MySQL
--  Projet IoT – Surveillance du bruit en temps réel
-- ============================================================

CREATE DATABASE IF NOT EXISTS noise_monitor
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE noise_monitor;

-- ============================================================
--  TABLE : capteurs
--  Représente chaque nœud ESP32 déployé sur le terrain
-- ============================================================
CREATE TABLE IF NOT EXISTS capteurs (
  id            INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  nom           VARCHAR(100)     NOT NULL,
  localisation  VARCHAR(255)     NOT NULL,
  latitude      DECIMAL(10,7)    NOT NULL,
  longitude     DECIMAL(10,7)    NOT NULL,
  statut        ENUM('actif','inactif','maintenance') NOT NULL DEFAULT 'actif',
  date_creation DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  INDEX idx_statut (statut)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
--  TABLE : mesures_bruit
--  Enregistre chaque mesure envoyée par un ESP32
-- ============================================================
CREATE TABLE IF NOT EXISTS mesures_bruit (
  id          BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  capteur_id  INT UNSIGNED     NOT NULL,
  niveau_db   DECIMAL(5,2)     NOT NULL COMMENT 'Niveau sonore en décibels (0-194 dB)',
  date_mesure DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  INDEX idx_capteur_date (capteur_id, date_mesure),
  INDEX idx_date_mesure  (date_mesure),

  CONSTRAINT fk_mesures_capteur
    FOREIGN KEY (capteur_id) REFERENCES capteurs (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
--  TABLE : alertes
--  Générée automatiquement quand niveau_db > seuil
-- ============================================================
CREATE TABLE IF NOT EXISTS alertes (
  id          INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  capteur_id  INT UNSIGNED     NOT NULL,
  niveau_db   DECIMAL(5,2)     NOT NULL,
  seuil       DECIMAL(5,2)     NOT NULL DEFAULT 80.00,
  statut      ENUM('active','acquittee','resolue') NOT NULL DEFAULT 'active',
  date_alerte DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,

  PRIMARY KEY (id),
  INDEX idx_alerte_capteur (capteur_id),
  INDEX idx_alerte_statut  (statut),
  INDEX idx_alerte_date    (date_alerte),

  CONSTRAINT fk_alertes_capteur
    FOREIGN KEY (capteur_id) REFERENCES capteurs (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ============================================================
--  DONNÉES DE TEST – Capteurs
-- ============================================================
INSERT INTO capteurs (nom, localisation, latitude, longitude, statut) VALUES
  ('Capteur-A1', 'Carrefour Akwa, Avenue de Gaulle',        4.0500000, 9.6950000, 'actif'),
  ('Capteur-B2', 'Marché Central, Rue Joffre',              4.0480000, 9.7020000, 'actif'),
  ('Capteur-C3', 'Rond-point Deido, Bvd de la Liberté',     4.0620000, 9.6880000, 'actif'),
  ('Capteur-D4', 'Zone Portuaire, Quai des Bateaux',        4.0390000, 9.6990000, 'maintenance'),
  ('Capteur-E5', 'Bonanjo – Quartier Administratif',        4.0430000, 9.6920000, 'actif');

-- ============================================================
--  DONNÉES DE TEST – Mesures (48 dernières heures)
-- ============================================================
INSERT INTO mesures_bruit (capteur_id, niveau_db, date_mesure) VALUES
  (1, 72.5,  NOW() - INTERVAL 47 HOUR),
  (1, 68.0,  NOW() - INTERVAL 45 HOUR),
  (1, 85.3,  NOW() - INTERVAL 40 HOUR),
  (1, 91.2,  NOW() - INTERVAL 35 HOUR),
  (1, 74.8,  NOW() - INTERVAL 30 HOUR),
  (1, 62.1,  NOW() - INTERVAL 24 HOUR),
  (1, 78.9,  NOW() - INTERVAL 18 HOUR),
  (1, 88.4,  NOW() - INTERVAL 12 HOUR),
  (1, 65.3,  NOW() - INTERVAL  6 HOUR),
  (1, 79.2,  NOW() - INTERVAL  1 HOUR),
  (2, 55.0,  NOW() - INTERVAL 46 HOUR),
  (2, 61.7,  NOW() - INTERVAL 42 HOUR),
  (2, 93.5,  NOW() - INTERVAL 38 HOUR),
  (2, 77.2,  NOW() - INTERVAL 32 HOUR),
  (2, 58.9,  NOW() - INTERVAL 25 HOUR),
  (2, 82.1,  NOW() - INTERVAL 14 HOUR),
  (2, 70.4,  NOW() - INTERVAL  8 HOUR),
  (2, 66.8,  NOW() - INTERVAL  2 HOUR),
  (3, 45.3,  NOW() - INTERVAL 44 HOUR),
  (3, 57.6,  NOW() - INTERVAL 36 HOUR),
  (3, 63.9,  NOW() - INTERVAL 28 HOUR),
  (3, 52.4,  NOW() - INTERVAL 20 HOUR),
  (3, 48.7,  NOW() - INTERVAL 10 HOUR),
  (3, 59.1,  NOW() - INTERVAL  3 HOUR),
  (5, 84.7,  NOW() - INTERVAL 43 HOUR),
  (5, 79.3,  NOW() - INTERVAL 33 HOUR),
  (5, 86.5,  NOW() - INTERVAL 22 HOUR),
  (5, 71.8,  NOW() - INTERVAL 15 HOUR),
  (5, 90.2,  NOW() - INTERVAL  5 HOUR),
  (5, 76.4,  NOW() - INTERVAL  1 HOUR);

-- ============================================================
--  DONNÉES DE TEST – Alertes
-- ============================================================
INSERT INTO alertes (capteur_id, niveau_db, seuil, statut, date_alerte) VALUES
  (1, 85.3,  80, 'resolue',    NOW() - INTERVAL 40 HOUR),
  (1, 91.2,  80, 'acquittee',  NOW() - INTERVAL 35 HOUR),
  (1, 88.4,  80, 'resolue',    NOW() - INTERVAL 12 HOUR),
  (2, 93.5,  80, 'resolue',    NOW() - INTERVAL 38 HOUR),
  (2, 82.1,  80, 'acquittee',  NOW() - INTERVAL 14 HOUR),
  (5, 84.7,  80, 'resolue',    NOW() - INTERVAL 43 HOUR),
  (5, 86.5,  80, 'active',     NOW() - INTERVAL 22 HOUR),
  (5, 90.2,  80, 'active',     NOW() - INTERVAL  5 HOUR);
