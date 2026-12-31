import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { db } from './db.js';
import moviesRouter from './routes/movies.js';
import imdbRouter from './routes/imdb.js';
import jellyfinRouter from './routes/jellyfin.js';
import settingsRouter from './routes/settings.js';
import systemRouter from './routes/system.js';

const app = express();

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(cors());
app.use(express.json({ limit: '512kb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// REST API routes
app.use('/api', moviesRouter);
app.use('/api/imdb', imdbRouter);
app.use('/api/jellyfin', jellyfinRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/system', systemRouter);

// Serve built frontend in production with long-term caching for hashed Vite assets
if (fs.existsSync(config.clientDistDir)) {
  app.use(
    '/assets',
    express.static(path.join(config.clientDistDir, 'assets'), {
      maxAge: '365d',
      immutable: true,
    })
  );
  app.use(
    express.static(config.clientDistDir, {
      maxAge: 0,
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(config.clientDistDir, 'index.html'));
  });
}

// 404 for unknown API routes
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API-Endpunkt nicht gefunden.' });
});

// Central error handler
app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(500).json({ error: err.message || 'Interner Serverfehler.' });
});

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(`Server läuft auf http://0.0.0.0:${config.port}`);
  console.log(`SQLite DB: ${config.dbPath}`);
});

// Graceful shutdown: WAL sauber in die Hauptdatei schreiben, bevor systemd beendet/neustartet
function shutdown(signal) {
  console.log(`${signal} empfangen – beende sauber…`);
  server.close(() => {
    try {
      db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      db.close();
    } catch {
      // ignore close errors
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
