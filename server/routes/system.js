import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import express, { Router } from 'express';
import { config } from '../config.js';
import {
  BACKUPS_DIR,
  createBackup,
  db,
  ensureSchemaIntegrity,
  getBackupFilePath,
  getDataCounts,
  getEffectiveConfig,
  getMigrationStatus,
  listBackups,
  restoreBackup,
  restoreFromBackupFile,
  runMigrations,
  verifyCountsNotReduced,
} from '../db.js';
import { sendBackupToDiscord } from '../services/discordService.js';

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

// GET /api/system/export/csv  -> UTF-8 CSV (Excel-kompatibel mit ';') inkl. Boxset-Inhalten
function csvCell(val) {
  if (val === null || val === undefined) return '';
  const str = String(val).replace(/\r?\n/g, ' ');
  if (str.includes(';') || str.includes('"')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

router.get('/export/csv', (_req, res) => {
  const movies = db
    .prepare(
      `SELECT * FROM movies
       ORDER BY list_type ASC, lower(title) ASC`
    )
    .all();

  const itemRows = db
    .prepare('SELECT boxset_id, title, year FROM boxset_items ORDER BY sort_order ASC, year ASC, id ASC')
    .all();

  const itemsByBox = new Map();
  for (const row of itemRows) {
    if (!itemsByBox.has(row.boxset_id)) itemsByBox.set(row.boxset_id, []);
    itemsByBox.get(row.boxset_id).push(row.year ? `${row.title} (${row.year})` : row.title);
  }

  const headers = [
    'Liste',
    'Titel',
    'Jahr',
    'Format',
    'Edition',
    'Enthaltene Filme',
    'IMDb-ID',
    'Bewertung',
    'Regie',
    'Genre',
    'Tonformat',
    'Regal',
    'Prioritaet',
    'Notizen',
  ];

  const lines = [headers.join(';')];
  for (const m of movies) {
    const contained = (itemsByBox.get(m.id) || []).join(' | ');
    lines.push(
      [
        m.list_type === 'wishlist' ? 'Wunschliste' : 'Sammlung',
        m.title,
        m.year,
        m.format,
        m.edition,
        contained,
        m.imdb_id,
        m.imdb_rating,
        m.director,
        m.genre,
        m.audio_format,
        m.shelf_location,
        m.list_type === 'wishlist' ? m.priority : '',
        m.notes,
      ]
        .map(csvCell)
        .join(';')
    );
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="bluray-sammlung-${dateStamp}.csv"`);
  res.send(`\uFEFF${lines.join('\r\n')}`);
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

// POST /api/system/backups/upload  -> .db-Backup hochladen, validieren, Schema prüfen & migrieren
router.post(
  '/backups/upload',
  express.raw({ type: 'application/octet-stream', limit: '50mb' }),
  (req, res) => {
    try {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 100) {
        return res.status(400).json({ error: 'Ungültige oder leere Backup-Datei.' });
      }
      // SQLite-3 Magic Header prüfen ("SQLite format 3\0")
      const header = buf.subarray(0, 16).toString('utf8');
      if (header !== 'SQLite format 3\0') {
        return res.status(400).json({ error: 'Die Datei ist keine gültige SQLite-Datenbank (.db).' });
      }

      fs.mkdirSync(BACKUPS_DIR, { recursive: true });
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const uploadedName = `bluray-backup-${stamp}-upload.db`;
      const uploadedPath = path.join(BACKUPS_DIR, uploadedName);
      fs.writeFileSync(uploadedPath, buf);

      // Vorherigen Stand immer automatisch sichern
      const safetyBackup = createBackup('pre-upload-restore');

      // Daten über gemeinsame Spalten sauber übernehmen & fehlende Tabellen/Spalten ergänzen
      restoreFromBackupFile(uploadedPath);
      const migrationResult = runMigrations();
      const addedColumns = ensureSchemaIntegrity();

      res.json({
        ok: true,
        uploadedName,
        safetyBackup,
        migrationResult,
        addedColumns,
        counts: getDataCounts(),
        backups: listBackups(),
        migrations: getMigrationStatus(),
      });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Backup-Import fehlgeschlagen.' });
    }
  }
);

// POST /api/system/backup/discord  -> sendet aktuelles DB-Backup an den Discord-Webhook
router.post('/backup/discord', async (req, res) => {
  try {
    const effective = getEffectiveConfig();
    if (!effective.discordWebhookUrl) {
      return res.status(400).json({ error: 'Kein Discord-Webhook in den Einstellungen hinterlegt.' });
    }
    const backup = createBackup('discord');
    const counts = getDataCounts();
    const panelUrl =
      effective.panelUrl ||
      (typeof req.body?.panelUrl === 'string' ? req.body.panelUrl.trim().replace(/\/+$/, '') : '');
    const result = await sendBackupToDiscord(getBackupFilePath(backup.filename), {
      webhookUrl: effective.discordWebhookUrl,
      reason: `Manuelles Backup (Sammlung: ${counts.collection}, Wunschliste: ${counts.wishlist})`,
      version: readLocalVersion(),
      movieCount: counts.moviesTotal,
      panelUrl,
    });
    res.json({ ok: true, backup, discord: result, backups: listBackups() });
  } catch (err) {
    res.status(502).json({ error: err.message || 'Discord-Backup fehlgeschlagen.' });
  }
});

// POST /api/system/update (sicheres Update: Backup -> Discord -> DB schützen -> git pull -> npm ci -> build -> migrate -> auto-restart)
router.post('/update', async (_req, res) => {
  const isGitRepo = fs.existsSync(path.join(rootDir, '.git'));
  if (!isGitRepo) {
    return res.status(400).json({
      error: 'Dieses Verzeichnis ist kein Git-Repository. Auf dem LXC nach dem Klonen funktioniert das Ein-Klick-Update direkt.',
    });
  }

  let safetyBackup = null;

  try {
    // 1. Aktuelle Bestandszahlen merken + WAL vollständig schreiben + Backup in data/backups/
    const countsBefore = getDataCounts();
    safetyBackup = createBackup('pre-update');
    const safetyBackupPath = getBackupFilePath(safetyBackup.filename);

    // 1b. Optionales Backup an Discord-Webhook senden (darf das Update niemals blockieren)
    let discordBackup = null;
    try {
      const effective = getEffectiveConfig();
      if (effective.discordWebhookUrl) {
        discordBackup = await sendBackupToDiscord(safetyBackupPath, {
          webhookUrl: effective.discordWebhookUrl,
          reason: `Vor Update (Sammlung: ${countsBefore.collection}, Wunschliste: ${countsBefore.wishlist})`,
          version: readLocalVersion(),
          movieCount: countsBefore.moviesTotal,
          panelUrl: effective.panelUrl,
        });
      }
    } catch (discordErr) {
      discordBackup = { sent: false, error: discordErr.message };
    }

    // 2. Lokale Änderungen (z. B. getrackte data/goldymovies.db-shm / -wal) sauber stashen
    try {
      await execFileAsync('git', ['stash', 'push', '-m', `pre-update-${Date.now()}`], {
        cwd: rootDir,
        timeout: 15000,
      });
    } catch {
      // Falls nichts zu stashen ist, einfach weitermachen
    }

    // 3. Git Pull
    const pull = await execFileAsync('git', ['pull', '--ff-only'], {
      cwd: rootDir,
      timeout: 30000,
    });

    // 4. Alle Tabellen (Sammlung, Wunschliste, Boxsets, Einstellungen, Einmalig, Verkleinern)
    //    sicher über SQLite ATTACH aus dem Backup zurückspielen (kein blindes cp über offene WAL-DB!)
    if (safetyBackupPath && fs.existsSync(safetyBackupPath)) {
      restoreFromBackupFile(safetyBackupPath);
    }

    // 5. Non-destruktive Migrationen ausführen & Bestandszahlen strikt gegenprüfen
    const migrationResult = runMigrations();
    const countsAfter = getDataCounts();
    const verification = verifyCountsNotReduced(countsBefore, countsAfter);
    if (!verification.ok) {
      // Sicherheits-Rollback aus dem Backup, falls jemals auch nur 1 Eintrag fehlen sollte
      restoreFromBackupFile(safetyBackupPath);
      throw new Error(
        `Daten-Schutz ausgelöst (${verification.lost.join(', ')}). Backup wurde automatisch wiederhergestellt.`
      );
    }

    // 6. Alle Abhängigkeiten inkl. devDependencies (vite!) installieren & Frontend bauen
    const buildEnv = { ...process.env, NODE_ENV: 'development' };
    await execFileAsync('npm', ['ci', '--include=dev'], { cwd: rootDir, env: buildEnv, timeout: 120000 });
    await execFileAsync('npm', ['run', 'build'], { cwd: rootDir, env: buildEnv, timeout: 120000 });

    // Version-Cache zurücksetzen
    versionCache = { checkedAt: 0, latestVersion: null };

    res.json({
      ok: true,
      restarting: true,
      message: `Update installiert – ${countsAfter.collection} Sammlung & ${countsAfter.wishlist} Wunschliste vollständig erhalten. Server startet neu…`,
      pullOutput: pull.stdout.trim(),
      safetyBackup,
      discordBackup,
      migrationResult,
      countsBefore,
      countsAfter,
      migrations: getMigrationStatus(),
      currentVersion: readLocalVersion(),
    });

    // Sauber beenden, damit systemd (Restart=always) sofort den neuen Backend-Code lädt
    setTimeout(() => {
      try {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        db.close();
      } catch {
        // ignore close errors
      }
      process.exit(0);
    }, 600).unref();
  } catch (err) {
    res.status(500).json({
      error: err.message || 'Update fehlgeschlagen. Deine Datenbank wurde über das Sicherheitsbackup geschützt.',
      safetyBackup,
    });
  }
});

export default router;
