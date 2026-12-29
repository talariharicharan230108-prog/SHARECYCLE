'use strict';

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const config = require('./config/env');
const {
  corsMiddleware,
  requestLogger,
  sanitizeRequest,
  apiLimiter,
} = require('./middleware/security');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const routes = require('./routes');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  if (config.isProduction) {
    app.set('trust proxy', 1);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: config.isProduction
        ? {
            directives: {
              ...helmet.contentSecurityPolicy.getDefaultDirectives(),
              'img-src': ["'self'", 'data:', 'blob:', ...config.corsOrigins],
            },
          }
        : false,
    })
  );
  app.use(corsMiddleware);
  app.use(requestLogger);

  // Serve lightweight zero-build static fallback UI (no Vite/Rollup required)
  const staticUiDir = path.resolve(__dirname, '../public');
  app.use('/app', express.static(staticUiDir));

  // Global rate limiter & body parsing for API
  app.use(config.apiPrefix, apiLimiter);
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(sanitizeRequest);

  app.get('/', (_req, res) => {
    res.json({
      success: true,
      name: 'ShareCycle API',
      tagline: 'Why Buy When You Can Borrow?',
      version: '1.0.0',
      apiBase: config.apiPrefix,
      health: `${config.apiPrefix}/health`,
      demoUi: '/app',
    });
  });

  app.use(config.apiPrefix, routes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
