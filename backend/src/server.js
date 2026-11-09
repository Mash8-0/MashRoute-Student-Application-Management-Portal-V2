require('dotenv').config();
const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');

// Ensure runtime directories exist (a fresh deploy may not include empty dirs).
for (const dir of ['logs', 'uploads/temp', 'uploads/documents', 'uploads/loe']) {
  fs.mkdirSync(path.join(process.cwd(), dir), { recursive: true });
}

const logger = require('./config/logger');
const errorMiddleware = require('./middleware/error.middleware');
const routes = require('./routes');

const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 3001;
const API_VERSION = process.env.API_VERSION || 'v1';

function getAllowedOrigins() {
  return (process.env.ALLOWED_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function isAllowedDevOrigin(origin) {
  if (process.env.NODE_ENV === 'production' || !origin) return false;
  try {
    const url = new URL(origin);
    return ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  } catch {
    return false;
  }
}

// Behind Nginx / a reverse proxy in production, trust the first proxy hop so
// rate limiting, secure cookies, and req.ip use the real client address.
if (process.env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

// ─── Socket.io ────────────────────────────────────────────────────────────────
const io = new Server(httpServer, {
  cors: {
    origin: (origin, callback) => {
      const allowed = getAllowedOrigins();
      if (!origin || allowed.includes(origin) || isAllowedDevOrigin(origin)) callback(null, true);
      else callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  },
});

// Attach io to app so services can emit events via req.app.get('io')
app.set('io', io);

require('./security/socket').installSocketAuth(io);

// ─── Security ─────────────────────────────────────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

app.use(cors({
  origin: (origin, callback) => {
    const allowed = getAllowedOrigins();
    if (!origin || allowed.includes(origin) || isAllowedDevOrigin(origin)) callback(null, true);
    else callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));

// ─── Rate Limiting ────────────────────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX) || 1000,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path.startsWith(`/api/${API_VERSION}/auth/`),
  message: { success: false, message: 'Too many requests, please try again later' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX) || 100,
  message: { success: false, message: 'Too many auth attempts, please try again later' },
});

// Rate limiting is disabled in development to avoid blocking local testing
if (process.env.NODE_ENV === 'production') {
  app.use(globalLimiter);
  app.use(`/api/${API_VERSION}/auth/login`, authLimiter);
  app.use(`/api/${API_VERSION}/auth/forgot-password`, authLimiter);
}

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(compression());
app.use(cookieParser());
app.use(express.json({ limit: '10mb', verify: (req, _res, buffer) => { req.rawBody = buffer; } }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
// Private student files are served only by authenticated resource endpoints.
app.use('/uploads', (_req, res) => res.status(401).json({ success: false, message: 'Use an authenticated document download' }));

if (process.env.NODE_ENV !== 'test') {
  morgan.token('url', (req) => req.path.replace(/(\/offer-letter\/view\/)[^/]+/, '$1[REDACTED]'));
  app.use(morgan(':method :url :status :response-time ms', { stream: { write: (msg) => logger.http(msg.trim()) } }));
}

// ─── Health ───────────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'MashRoute API',
    version: API_VERSION,
    database: 'neon-postgresql',
    realtime: 'socket.io',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

app.get('/ready', async (_req, res) => {
  try {
    await require('./config/database').$queryRaw`SELECT 1`;
    const root = require('./config/storage').uploadsRoot;
    require('node:fs').mkdirSync(root, { recursive: true, mode: 0o700 });
    require('node:fs').accessSync(root, require('node:fs').constants.R_OK | require('node:fs').constants.W_OK);
    res.json({ ready: true, database: 'reachable', privateStorage: 'readable/writable' });
  } catch { res.status(503).json({ ready: false, message: 'Database or persistent storage is unavailable' }); }
});

// ─── API Routes ───────────────────────────────────────────────────────────────
// Meta calls this public, unversioned endpoint directly. Keep it outside the
// authenticated API router; verification is secured by WHATSAPP_VERIFY_TOKEN.
app.use('/api/webhooks/whatsapp', require('./routes/whatsapp-webhook.routes'));
app.use('/api/admin', require('./modules/admin/admin.routes'));
app.use(`/api/${API_VERSION}`, routes);

// ─── 404 ─────────────────────────────────────────────────────────────────────
app.use('*', (req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ─── Error Handler ────────────────────────────────────────────────────────────
app.use(errorMiddleware);

// ─── Start ────────────────────────────────────────────────────────────────────
httpServer.listen(PORT, () => {
  require('./modules/communications/events').startWorkers(io);
  logger.info(`🚀 MashRoute API on port ${PORT} [${process.env.NODE_ENV || 'development'}]`);
  logger.info(`📡 API: http://localhost:${PORT}/api/${API_VERSION}`);
  logger.info(`🔌 Socket.io: enabled`);
  logger.info(`🗄️  Database: Neon PostgreSQL`);
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM — shutting down gracefully');
  httpServer.close(() => process.exit(0));
});

process.on('unhandledRejection', (reason) => logger.error('Unhandled asynchronous operation failed'));

module.exports = { app, io };

if(process.env.NODE_ENV!=='test'&&process.env.STORAGE_SYNC_WORKER_ENABLED==='true'){
 let syncing=false;const timer=setInterval(async()=>{if(syncing)return;syncing=true;try{await require('./modules/storage/storage.service').syncPending();}catch{logger.error('Private storage sync failed; durable files retained');}finally{syncing=false;}},60000);timer.unref();
}
