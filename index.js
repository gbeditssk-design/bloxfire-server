'use strict';

require('dotenv').config();

const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const config = require('./config');
const { authenticate } = require('./middleware/auth');
const { HttpError } = require('./utils');

const app = express();
app.set('trust proxy', 1); // Render está atrás de um proxy: necessário para o IP real
app.disable('x-powered-by');

// Origens extra permitidas (só se o painel estiver noutro domínio).
const origins = (process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);

const authDomain = process.env.WEB_FIREBASE_AUTH_DOMAIN;

app.use(helmet({
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // necessário para o popup do Google
  crossOriginResourcePolicy: { policy: origins.length ? 'cross-origin' : 'same-origin' },
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'", 'https://www.gstatic.com', 'https://apis.google.com'],
      'frame-src': [...(authDomain ? ['https://' + authDomain] : []), 'https://accounts.google.com'],
      'style-src': ["'self'"],
      'img-src': ["'self'", 'data:'],
      'connect-src': [
        "'self'",
        'https://identitytoolkit.googleapis.com',
        'https://securetoken.googleapis.com',
        'https://www.googleapis.com'
      ],
      'object-src': ["'none'"],
      'frame-ancestors': ["'none'"],
      'upgrade-insecure-requests': config.isProd ? [] : null
    }
  },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));

// CORS: por omissão só o mesmo domínio. Só abre se definires ALLOWED_ORIGINS.
if (origins.length) {
  app.use('/api', cors({
    origin: (origin, cb) => cb(null, !origin || origins.includes(origin)),
    methods: ['GET', 'POST', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600
  }));
}

app.use(express.json({ limit: '10kb' }));

app.get('/healthz', (req, res) => res.type('text').send('ok'));

// Configuração PÚBLICA do Firebase Web (a apiKey web não é um segredo).
app.get('/api/public-config', (req, res) => {
  const cfg = {
    apiKey: process.env.WEB_FIREBASE_API_KEY,
    authDomain: process.env.WEB_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.WEB_FIREBASE_PROJECT_ID,
    appId: process.env.WEB_FIREBASE_APP_ID
  };
  if (!cfg.apiKey || !cfg.authDomain || !cfg.projectId) {
    return res.status(500).json({ error: 'Servidor sem configuração Firebase Web (variáveis WEB_FIREBASE_*).' });
  }
  res.set('Cache-Control', 'no-store').json(cfg);
});

const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: true, legacyHeaders: false });
const writeLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiados pedidos. Aguarda um minuto.', code: 'RATE_LIMIT' }
});
app.use('/api', apiLimiter);
app.use('/api', (req, res, next) => (req.method === 'GET' ? next() : writeLimiter(req, res, next)));

// ---- Tudo daqui para baixo exige administrador verificado no servidor ----
app.use('/api', (req, res, next) => (req.path === '/public-config' ? next() : authenticate(req, res, next)));

app.get('/api/me', (req, res) => {
  const a = req.admin;
  res.set('Cache-Control', 'no-store').json({
    admin: {
      uid: a.uid, email: a.email, displayName: a.displayName, role: a.role,
      permissions: a.permissions, dailyDiamondLimit: a.dailyDiamondLimit
    },
    limits: { maxDiamondsPerOperation: config.limits.maxDiamondsPerOperation }
  });
});

app.use('/api/stats', require('./routes/stats'));
app.use('/api/players', require('./routes/players'));
app.use('/api/players', require('./routes/rewards'));
app.use('/api/skins', require('./routes/catalog'));
app.use('/api/history', require('./routes/history'));
app.use('/api/admins', require('./routes/admins'));

app.use('/api', (req, res) => res.status(404).json({ error: 'Rota não encontrada.', code: 'NOT_FOUND' }));

app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: '5m' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, code: err.code });
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({ error: 'Pedido inválido.', code: 'BAD_JSON' });
  }
  console.error('Erro interno:', err);
  res.status(500).json({ error: 'Erro interno do servidor.', code: 'INTERNAL' });
});

app.listen(config.port, '0.0.0.0', () => console.log(`BLOXFIRE ADMIN a correr na porta ${config.port}`));
