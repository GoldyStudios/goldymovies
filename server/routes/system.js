import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { config } from '../config.js';
import { db } from '../db.js';

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgPath = path.resolve(__dirname, '../../package.json');

const REPO_URL = 'https://github.com/GoldyStudios/goldymovies';
const RAW_PKG_URL = 'https://raw.githubusercontent.com/GoldyStudios/goldymovies/main/package.json';
const VERSION_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 Stunden, kein Hintergrund-Polling

let versionCache = {
  checkedAt: 0,
  latestVersion: null,
};

function readLocalVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return pkg.version || '1.0.0';
  } catch {
    return '1.0.0';
  }
}

function compareVersions(a, b) {
  const pa = String(a || '0').replace(/^v/, '').split('.').map((n) => Number(n) || 0);
  const pb = String(b || '0').replace(/^v/, '').split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const da = pa[i] || 0;
    const dbv = pb[i] || 0;
    if (da > dbv) return 1;
    if (da < dbv) return -1;
  }
  return 0;
}

async function fetchLatestVersion(force = false) {
  const now = Date.now();
  if (!force && versionCache.checkedAt > 0 && now - versionCache.checkedAt < VERSION_CACHE_TTL_MS) {
    return versionCache.latestVersion;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(RAW_PKG_URL, {
      method: 'GET',
      signal: controller.signal,
      headers: { 'User-Agent': 'bluray-dashboard' },
    });
    if (!res.ok) {
      versionCache = { checkedAt: now, latestVersion: null };
      return null;
    }
    const pkg = await res.json();
    const latest = typeof pkg?.version === 'string' ? pkg.version.trim() : null;
    versionCache = { checkedAt: now, latestVersion: latest };
    return latest;
  } catch {
    versionCache = { checkedAt: now, latestVersion: null };
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// GET /api/system/version
router.get('/version', async (req, res) => {
  const currentVersion = readLocalVersion();
  const latestVersion = await fetchLatestVersion(req.query.refresh === '1');
  const updateAvailable = Boolean(latestVersion && compareVersions(latestVersion, currentVersion) > 0);

  res.json({
    currentVersion,
    latestVersion,
    updateAvailable,
    repoUrl: `${REPO_URL}/tree/main`,
    releasesUrl: `${REPO_URL}/releases`,
    updateCommand: '/opt/bluray-dashboard/deploy/update.sh',
  });
});

// GET /api/system/backup  -> sauberes SQLite-Backup als Download
router.get('/backup', (_req, res, next) => {
  try {
    if (!fs.existsSync(config.dbPath)) {
      return res.status(404).json({ error: 'Datenbankdatei nicht gefunden.' });
    }
    // Alle WAL-Änderungen sauber in die Hauptdatei schreiben
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `bluray-backup-${dateStamp}.db`;
    res.download(config.dbPath, filename);
  } catch (err) {
    next(err);
  }
});

export default router;
