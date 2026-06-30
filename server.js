/**
 * server.js
 * Point d'entrée – Noise Monitor Platform
 * ESP32 → REST API Node.js → MySQL → Dashboard Web
 */

require('dotenv').config();

const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const cors       = require('cors');
const path       = require('path');

const noiseRoutes = require('./routes/noiseRoutes');
const alertRoutes = require('./routes/alertRoutes');
const statsRoutes = require('./routes/statsRoutes');
const { errorHandler, notFound } = require('./middlewares/errorHandler');

// ── Initialisation ──────────────────────────────────────────
const app    = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:3000').split(',');

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PATCH'],
  },
});

// Rendre io accessible dans les contrôleurs
app.set('io', io);

// ── Middlewares globaux ─────────────────────────────────────
app.use(cors({ origin: allowedOrigins }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Fichiers statiques (dashboard)
app.use(express.static(path.join(__dirname, 'public')));

// Logging simple des requêtes
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ── Routes API ──────────────────────────────────────────────
app.use('/api/noise',  noiseRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/stats',  statsRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, status: 'OK', timestamp: new Date().toISOString() });
});

// SPA fallback – sert index.html pour toutes les routes non-API
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── Gestion des erreurs ─────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

// ── Socket.IO – gestion connexions ─────────────────────────
io.on('connection', (socket) => {
  console.log(`🔌 Client connecté : ${socket.id}`);

  socket.on('disconnect', () => {
    console.log(`🔌 Client déconnecté : ${socket.id}`);
  });

  // Un client peut demander l'acquittement d'une alerte
  socket.on('acquitter_alerte', async (id) => {
    const AlertModel = require('./models/AlertModel');
    try {
      await AlertModel.updateStatus(id, 'acquittee');
      io.emit('alerte_acquittee', { id });
    } catch (e) {
      console.error('Erreur acquittement alerte :', e.message);
    }
  });
});

// ── Démarrage du serveur ────────────────────────────────────
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log('');
  console.log('╔══════════════════════════════════════════════╗');
  console.log('║       NOISE MONITOR – Serveur démarré        ║');
  console.log(`║  🌐 http://localhost:${PORT}                    ║`);
  console.log(`║  🔧 Environnement : ${process.env.NODE_ENV || 'development'}              ║`);
  console.log('╚══════════════════════════════════════════════╝');
  console.log('');
});

module.exports = { app, io };
