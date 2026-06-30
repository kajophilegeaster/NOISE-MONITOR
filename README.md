# 🔊 Noise Monitor – Plateforme IoT de Surveillance Sonore

> Surveillance du bruit en temps réel via capteurs ESP32 connectés à un serveur Node.js et visualisés sur un dashboard web.

```
ESP32 (capteur son) → REST API Node.js → MySQL → Dashboard Web (Socket.IO)
```

---

## 📁 Arborescence du projet

```
noise-monitor/
│
├── server.js                  # Point d'entrée serveur
├── package.json
├── .env                       # Variables d'environnement
├── esp32_noise_sensor.ino     # Firmware Arduino pour ESP32
│
├── config/
│   └── database.js            # Pool de connexions MySQL
│
├── controllers/
│   ├── noiseController.js     # Logique mesures de bruit
│   └── alertController.js     # Logique alertes
│
├── routes/
│   ├── noiseRoutes.js         # Routes /api/noise
│   ├── alertRoutes.js         # Routes /api/alerts
│   └── statsRoutes.js         # Route  /api/stats
│
├── models/
│   ├── NoiseModel.js          # Requêtes SQL – mesures_bruit
│   ├── AlertModel.js          # Requêtes SQL – alertes
│   └── CapteurModel.js        # Requêtes SQL – capteurs
│
├── services/
│   └── alertService.js        # Génération automatique des alertes
│
├── middlewares/
│   ├── validate.js            # Validation des données ESP32
│   └── errorHandler.js        # Gestionnaire d'erreurs global
│
├── database/
│   └── schema.sql             # Schéma MySQL + données de test
│
└── public/                    # Dashboard web statique
    ├── index.html
    ├── css/
    │   └── dashboard.css
    └── js/
        └── dashboard.js
```

---

## ⚙️ Installation

### Prérequis
- Node.js ≥ 18
- MySQL ≥ 8.0
- npm ≥ 9

### 1. Cloner et installer les dépendances

```bash
cd noise-monitor
npm install
```

### 2. Configurer la base de données

```bash
mysql -u root -p < database/schema.sql
```

### 3. Configurer l'environnement

Éditer le fichier `.env` :

```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=votre_mot_de_passe
DB_NAME=noise_monitor
ALERT_THRESHOLD=80
```

### 4. Démarrer le serveur

```bash
# Production
npm start

# Développement (rechargement auto)
npm run dev
```

Le dashboard est accessible sur : **http://localhost:3000**

---

## 📡 Documentation API

### Base URL
```
http://localhost:3000/api
```

---

### POST `/api/noise`
**Description :** Enregistre une nouvelle mesure sonore (envoyée par un ESP32).

**Body JSON :**
```json
{
  "capteur_id": 1,
  "niveau_db": 78.5
}
```

**Réponse 201 :**
```json
{
  "success": true,
  "message": "Mesure enregistrée avec succès",
  "data": {
    "id": 42,
    "capteur_id": 1,
    "capteur_nom": "Capteur-A1",
    "localisation": "Carrefour Akwa, Avenue de Gaulle",
    "niveau_db": 78.5,
    "date_mesure": "2024-06-07T14:30:00.000Z"
  }
}
```

**Erreur 400 (validation) :**
```json
{
  "success": false,
  "message": "Données invalides",
  "errors": ["niveau_db doit être compris entre 0 et 194 dB"]
}
```

---

### GET `/api/noise`
**Description :** Liste paginée des mesures.

**Paramètres query :**
| Paramètre   | Type    | Défaut | Description                    |
|-------------|---------|--------|--------------------------------|
| `limit`     | integer | 50     | Nombre de résultats (max: 500) |
| `offset`    | integer | 0      | Décalage pour la pagination    |
| `capteur_id`| integer | —      | Filtre par capteur             |

**Réponse 200 :**
```json
{
  "success": true,
  "count": 20,
  "data": [
    {
      "id": 42,
      "capteur_id": 1,
      "capteur_nom": "Capteur-A1",
      "localisation": "Carrefour Akwa",
      "niveau_db": 78.5,
      "date_mesure": "2024-06-07T14:30:00.000Z"
    }
  ]
}
```

---

### GET `/api/noise/latest`
**Description :** Dernière mesure de chaque capteur actif (utilisée pour la carte).

---

### GET `/api/noise/history/:capteur_id`
**Description :** Historique temporel pour les graphiques.

**Paramètres query :**
| Paramètre | Type    | Défaut | Description              |
|-----------|---------|--------|--------------------------|
| `minutes` | integer | 60     | Durée de l'historique    |

---

### GET `/api/alerts`
**Description :** Liste des alertes.

**Paramètres query :**
| Paramètre | Valeurs                           | Description        |
|-----------|-----------------------------------|--------------------|
| `statut`  | `active`, `acquittee`, `resolue`  | Filtre par statut  |
| `limit`   | integer                           | Max résultats      |

---

### PATCH `/api/alerts/:id`
**Description :** Mettre à jour le statut d'une alerte.

**Body JSON :**
```json
{ "statut": "acquittee" }
```

---

### GET `/api/stats`
**Description :** Statistiques globales des 24 dernières heures.

**Réponse :**
```json
{
  "success": true,
  "data": {
    "capteurs_actifs": 4,
    "niveau_moyen": 68.3,
    "niveau_max": 93.5,
    "mesures_en_alerte": 5
  }
}
```

---

### GET `/api/health`
**Description :** Vérification de l'état du serveur.

---

## 🔌 Socket.IO – Événements temps réel

### Événements émis par le serveur → clients

| Événement        | Payload                    | Description                        |
|------------------|----------------------------|------------------------------------|
| `nouvelle_mesure`| Objet mesure               | Nouvelle mesure reçue d'un ESP32   |
| `nouvelle_alerte`| Objet alerte               | Alerte générée automatiquement     |
| `alerte_acquittee`| `{ id }`                  | Alerte acquittée par un opérateur  |

### Événements émis par les clients → serveur

| Événement           | Payload | Description                     |
|---------------------|---------|---------------------------------|
| `acquitter_alerte`  | id      | Demande d'acquittement d'alerte |

---

## 🔴 Logique d'alerte automatique

Lorsqu'une mesure est reçue avec `niveau_db > ALERT_THRESHOLD` (défaut : 80 dB) :
1. Une alerte est insérée dans la table `alertes` avec statut `active`
2. L'alerte est diffusée en temps réel via `socket.io.emit('nouvelle_alerte', ...)`
3. Le badge rouge du menu "Alertes" se met à jour automatiquement
4. Un toast rouge apparaît sur le dashboard

---

## 🔧 Exemple de requête ESP32 (cURL)

```bash
curl -X POST http://localhost:3000/api/noise \
  -H "Content-Type: application/json" \
  -d '{"capteur_id": 1, "niveau_db": 85.2}'
```

---

## 📊 Schéma de la base de données

```
capteurs          mesures_bruit         alertes
─────────         ─────────────         ───────
id (PK)       ←── capteur_id (FK)   ←── capteur_id (FK)
nom               id (PK)               id (PK)
localisation      niveau_db             niveau_db
latitude          date_mesure           seuil
longitude                               statut
statut                                  date_alerte
date_creation
```

---

## 🚀 Déploiement (production)

### Variables d'environnement obligatoires
```env
NODE_ENV=production
DB_PASSWORD=mot_de_passe_fort
API_KEY=cle_api_aleatoire_longue
CORS_ORIGINS=https://votre-domaine.com
```

### Avec PM2 (gestionnaire de processus)
```bash
npm install -g pm2
pm2 start server.js --name noise-monitor
pm2 startup
pm2 save
```

### Avec Docker (optionnel)
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
```

---

## 📝 Notes académiques

- **Architecture MVC** : séparation claire Models / Controllers / Routes
- **Sécurité** : validation stricte des entrées, gestion des erreurs centralisée
- **Temps réel** : Socket.IO permet la mise à jour sans rechargement de page
- **Scalabilité** : le pool MySQL et l'architecture modulaire permettent une montée en charge
- **IoT** : le firmware ESP32 intègre une conversion ADC → dB SPL réaliste

---

*Projet académique – Surveillance IoT du bruit urbain – Douala, Cameroun*
