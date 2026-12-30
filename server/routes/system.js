import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { config } from '../config.js';
import {
  createBackup,
  db,
  getBackupFilePath,
  getMigrationStatus,
  listBackups,
  restoreBackup,
  runMigrations,
} from '../db.js';

const execFileAsync = promisify(execFile);
const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const pkgPath = path.join(rootDir, 'package.json');

const REPO_URL = 'https://github.com/GoldyStudios/goldymovies';
const RAW_PKG_URL = 'https://raw.githubusercontent.com/GoldyStudios/goldymovies/main/package.json';
const LATEST_RELEASE_URL = 'https://api.github.com/repos/GoldyStudios/goldymovies/releases/latest';
const VERSION_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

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

async function fetchWithTimeout(url, timeoutMs = 5000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        'User-Agent': 'bluray-dashboard',
        Accept: 'application/json',
        'Cache-Control': 'no-cache',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLatestVersion(force = false) {
  const now = Date.now();
  if (!force && versionCache.checkedAt > 0 && now - versionCache.checkedAt < VERSION_CACHE_TTL_MS) {
    return versionCache.latestVersion;
  }

  let latestFromRelease = null;
  let latestFromPkg = null;

  try {
    const relRes = await fetchWithTimeout(LATEST_RELEASE_URL, 5000);
    if (relRes.ok) {
      const rel = await relRes.json();
      if (typeof rel?.tag_name === 'string' && rel.tag_name.trim()) {
        latestFromRelease = rel.tag_name.trim().replace(/^v/i, '');
      }
    }
  } catch {
    // fallback to package.json
  }

  try {
    const url = force ? `${RAW_PKG_URL}?t=${now}` : RAW_PKG_URL;
    const pkgRes = await fetchWithTimeout(url, 5000);
    if (pkgRes.ok) {
      const pkg = await pkgRes.json();
      if (typeof pkg?.version === 'string' && pkg.version.trim()) {
        latestFromPkg = pkg.version.trim().replace(/^v/i, '');
      }
    }
  } catch {
    // ignore
  }

  let latest = latestFromRelease || latestFromPkg;
  if (latestFromRelease && latestFromPkg) {
    latest = compareVersions(latestFromPkg, latestFromRelease) > 0 ? latestFromPkg : latestFromRelease;
  }

  versionCache = { checkedAt: now, latestVersion: latest };
  return latest;
}

// GET /api/system/version
router.get('/version', async (req, res) => {
  const currentVersion = readLocalVersion();
  const latestVersion = await fetchLatestVersion(req.query.refresh === '1');
  const updateAvailable = Boolean(latestVersion && compareVersions(latestVersion, currentVersion) > 0);
  const isGitRepo = fs.existsSync(path.join(rootDir, '.git'));

  res.json({
    currentVersion,
    latestVersion,
    updateAvailable,
    isGitRepo,
    repoUrl: `${REPO_URL}/tree/main`,
    releasesUrl: `${REPO_URL}/releases`,
    updateCommand: '/opt/bluray-dashboard/deploy/update.sh',
    migrations: getMigrationStatus(),
  });
});

// GET /api/system/backup (sofortiger Download der aktuellen DB)
router.get('/backup', (_req, res, next) => {
  try {
    if (!fs.existsSync(config.dbPath)) {
      return res.status(404).json({ error: 'Datenbankdatei nicht gefunden.' });
    }
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    const dateStamp = new Date().toISOString().slice(0, 10);
    res.download(config.dbPath, `bluray-backup-${dateStamp}.db`);
  } catch (err) {
    next(err);
  }
});

// GET /api/system/backups (Liste aller gespeicherten Backups in data/backups/)
router.get('/backups', (_req, res) => {
  res.json({
    backups: listBackups(),
    migrations: getMigrationStatus(),
  });
});

// POST /api/system/backups (manuelles Backup in data/backups/ anlegen)
router.post('/backups', (_req, res, next) => {
  try {
    const created = createBackup('manual');
    res.status(201).json({
      backup: created,
      backups: listBackups(),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/system/backups/:filename/download
router.get('/backups/:filename/download', (req, res) => {
  const filePath = getBackupFilePath(req.params.filename);
  if (!filePath) {
    return res.status(404).json({ error: 'Backup nicht gefunden.' });
  }
  res.download(filePath, path.basename(filePath));
});

// POST /api/system/backups/:filename/restore (sichert aktuellen Stand vor dem Restore!)
router.post('/backups/:filename/restore', (req, res, next) => {
  try {
    const result = restoreBackup(req.params.filename);
    res.json({
      ok: true,
      ...result,
      backups: listBackups(),
      migrations: getMigrationStatus(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/system/migrate (non-destruktive Schema-Migration ausführen)
router.post('/migrate', (_req, res, next) => {
  try {
    const result = runMigrations();
    res.json({
      ok: true,
      ...result,
      backups: listBackups(),
      migrations: getMigrationStatus(),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/system/update (sicheres Update: Backup -> DB schützen -> git pull -> npm ci -> build -> migrate)
router.post('/update', async (_req, res) => {
  const isGitRepo = fs.existsSync(path.join(rootDir, '.git'));
  if (!isGitRepo) {
    return res.status(400).json({
      error: 'Dieses Verzeichnis ist kein Git-Repository. Auf dem LXC nach dem Klonen funktioniert das Ein-Klick-Update direkt.',
    });
  }

  let safetyBackup = null;
  let tempDbCopy = null;

  try {
    // 1. Sicherheitsbackup in data/backups/ (nicht von Git verfolgt!)
    safetyBackup = createBackup('pre-update');

    // 2. Aktive DB zusätzlich sichern, damit git pull niemals lokale Daten überschreibt
    tempDbCopy = path.join(rootDir, 'data', `.update-preserve-${Date.now()}.db`);
    fs.copyFileSync(config.dbPath, tempDbCopy);

    // 3. Lokale Änderungen (z. B. getrackte data/goldymovies.db-shm / -wal) sauber stashen,
    //    damit git pull --ff-only niemals daran scheitert
    try {
      await execFileAsync('git', ['stash', 'push', '-m', `pre-update-${Date.now()}`], {
        cwd: rootDir,
        timeout: 15000,
      });
    } catch {
      // Falls nichts zu stashen ist, einfach weitermachen
    }

    // 4. Git Pull
    const pull = await execFileAsync('git', ['pull', '--ff-only'], {
      cwd: rootDir,
      timeout: 30000,
    });

    // 5. Lokale DB garantieren (falls Git sie berührt haben sollte)
    if (fs.existsSync(tempDbCopy)) {
      fs.copyFileSync(tempDbCopy, config.dbPath);
      fs.unlinkSync(tempDbCopy);
      tempDbCopy = null;
    }

    // 6. Alle Abhängigkeiten inkl. devDependencies (vite!) installieren & Frontend bauen
    //    --include=dev ist wichtig, da systemd mit NODE_ENV=production läuft und npm ci sonst vite überspringt!
    const buildEnv = { ...process.env, NODE_ENV: 'development' };
    await execFileAsync('npm', ['ci', '--include=dev'], { cwd: rootDir, env: buildEnv, timeout: 120000 });
    await execFileAsync('npm', ['run', 'build'], { cwd: rootDir, env: buildEnv, timeout: 120000 });

    // 7. Non-destruktive Migrationen auf den erhaltenen Daten ausführen
    const migrationResult = runMigrations();

    // Version-Cache zurücksetzen
    versionCache = { checkedAt: 0, latestVersion: null };

    res.json({
      ok: true,
      message: 'Update erfolgreich installiert und Datenbank migriert (alle Daten erhalten).',
      pullOutput: pull.stdout.trim(),
      safetyBackup,
      migrationResult,
      migrations: getMigrationStatus(),
      currentVersion: readLocalVersion(),
    });
  } catch (err) {
    if (tempDbCopy && fs.existsSync(tempDbCopy)) {
      try {
        fs.copyFileSync(tempDbCopy, config.dbPath);
        fs.unlinkSync(tempDbCopy);
      } catch {
        // ignore
      }
    }
    res.status(500).json({
      error: err.message || 'Update fehlgeschlagen. Deine Datenbank wurde über das Sicherheitsbackup geschützt.',
      safetyBackup,
    });
  }
});

export default router;
