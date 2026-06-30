/**
 * middlewares/errorHandler.js
 * Gestionnaire d'erreurs global Express
 */

const errorHandler = (err, req, res, next) => {
  console.error(`[ERROR] ${new Date().toISOString()} – ${req.method} ${req.path}`);
  console.error(err.stack || err.message);

  const status  = err.status || err.statusCode || 500;
  const message = err.message || 'Erreur interne du serveur';

  res.status(status).json({
    success: false,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};

const notFound = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route introuvable : ${req.method} ${req.originalUrl}`,
  });
};

module.exports = { errorHandler, notFound };
