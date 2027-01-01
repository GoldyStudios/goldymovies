import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { Router } from 'express';
import { db, getEffectiveConfig } from '../db.js';
import {
  findJellyfinDuplicateMovies,
  formatBytes,
  formatDisplayPath,
  getJellyfinStatus,
  searchJellyfinMovies,
  searchJellyfinSeries,
} from '../services/jellyfinService.js';

const router = Router();

// GET /api/jellyfin/status
router.get('/status', async (_req, res) => {
  const effective = getEffectiveConfig();
  const status = await getJellyfinStatus(effective);
  res.json(status);
});

// GET /api/jellyfin/search?q=&sizeFilter=&quality=&sort=&limit=&refresh=
router.get('/search', async (req, res) => {
  const effective = getEffectiveConfig();
  const query = String(req.query.q || '').trim();
  const sizeFilter = String(req.query.sizeFilter || 'all');
  const quality = String(req.query.quality || 'all');
  const sort = String(req.query.sort || 'recent');
  const ownedOnly = req.query.ownedOnly === '1';
  const limit = Math.min(Number(req.query.limit) || 60, 500);
  const refresh = req.query.refresh === '1';

  if (!effective.jellyfinUrl || !effective.jellyfinApiKey) {
    return res.status(400).json({
      error: 'Jellyfin ist noch nicht verbunden. Bitte URL und API-Key in den Einstellungen eintragen.',
      notConfigured: true,
    });
  }

  try {
    const data = await searchJellyfinMovies(query, effective, {
      limit,
      sizeFilter,
      quality,
      sort,
      ownedOnly,
      refresh,
    });
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error: err.message || 'Fehler bei der Abfrage von Jellyfin.',
    });
  }
});

// GET /api/jellyfin/series?q=&sort=&limit=&refresh=
router.get('/series', async (req, res) => {
  const effective = getEffectiveConfig();
  const query = String(req.query.q || '').trim();
  const sort = String(req.query.sort || 'size_desc');
  const limit = Math.min(Number(req.query.limit) || 100, 500);
  const refresh = req.query.refresh === '1';

  if (!effective.jellyfinUrl || !effective.jellyfinApiKey) {
    return res.status(400).json({
      error: 'Jellyfin ist noch nicht verbunden. Bitte URL und API-Key in den Einstellungen eintragen.',
      notConfigured: true,
    });
  }

  try {
    const data = await searchJellyfinSeries(query, effective, {
      limit,
      sort,
      refresh,
    });
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error: err.message || 'Fehler bei der Serien-Abfrage von Jellyfin.',
    });
  }
});

// GET /api/jellyfin/duplicates?refresh=
router.get('/duplicates', async (req, res) => {
  const effective = getEffectiveConfig();
  const refresh = req.query.refresh === '1';

  if (!effective.jellyfinUrl || !effective.jellyfinApiKey) {
    return res.status(400).json({
      error: 'Jellyfin ist noch nicht verbunden. Bitte URL und API-Key in den Einstellungen eintragen.',
      notConfigured: true,
    });
  }

  try {
    const data = await findJellyfinDuplicateMovies(effective, { refresh });
    res.json(data);
  } catch (err) {
    res.status(502).json({
      error: err.message || 'Fehler bei der Duplikat-Suche in Jellyfin.',
    });
  }
});

// GET /api/jellyfin/watch-once  -> lokal gespeicherte „Einmalig anschauen“-Liste (Jellyfin bleibt Read-Only)
router.get('/watch-once', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM jellyfin_watch_once ORDER BY size_bytes DESC, created_at DESC')
    .all();

  const totalSizeBytes = rows.reduce((sum, r) => sum + (Number(r.size_bytes) || 0), 0);
  const uhdCount = rows.filter((r) => r.quality === '4K UHD').length;

  res.json({
    count: rows.length,
    uhdCount,
    totalSizeBytes,
    totalSizeFormatted: formatBytes(totalSizeBytes),
    items: rows.map((r) => ({
      jellyfinId: r.jellyfin_id,
      title: r.title,
      year: r.year,
      sizeBytes: Number(r.size_bytes) || 0,
      sizeFormatted: formatBytes(Number(r.size_bytes) || 0),
      quality: r.quality,
      hdr: r.hdr,
      filePath: formatDisplayPath(r.file_path),
      posterUrl: r.poster_url,
      webUrl: r.web_url,
      createdAt: r.created_at,
    })),
  });
});

// POST /api/jellyfin/watch-once
router.post('/watch-once', (req, res) => {
  const b = req.body || {};
  const jellyfinId = String(b.jellyfinId || '').trim();
  const title = String(b.title || '').trim();
  if (!jellyfinId || !title) {
    return res.status(400).json({ error: 'jellyfinId und title sind erforderlich.' });
  }

  db.prepare(
    `INSERT INTO jellyfin_watch_once (
      jellyfin_id, title, year, size_bytes, quality, hdr, file_path, poster_url, web_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(jellyfin_id) DO UPDATE SET
      title = excluded.title,
      year = excluded.year,
      size_bytes = excluded.size_bytes,
      quality = excluded.quality,
      hdr = excluded.hdr,
      file_path = excluded.file_path,
      poster_url = excluded.poster_url,
      web_url = excluded.web_url`
  ).run(
    jellyfinId,
    title,
    b.year ? Number(b.year) : null,
    Number(b.sizeBytes) || 0,
    b.quality || null,
    b.hdr || null,
    b.filePath || null,
    b.posterUrl || null,
    b.webUrl || null
  );

  res.status(201).json({ ok: true, jellyfinId });
});

// DELETE /api/jellyfin/watch-once/:jellyfinId
router.delete('/watch-once/:jellyfinId', (req, res) => {
  db.prepare('DELETE FROM jellyfin_watch_once WHERE jellyfin_id = ?').run(
    String(req.params.jellyfinId)
  );
  res.status(204).end();
});

// GET /api/jellyfin/shrink  -> lokal gespeicherte „Verkleinern“-Liste (Jellyfin bleibt Read-Only)
router.get('/shrink', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM jellyfin_shrink ORDER BY size_bytes DESC, created_at DESC')
    .all();

  const totalSizeBytes = rows.reduce((sum, r) => sum + (Number(r.size_bytes) || 0), 0);
  const uhdCount = rows.filter((r) => r.quality === '4K UHD').length;

  res.json({
    count: rows.length,
    uhdCount,
    totalSizeBytes,
    totalSizeFormatted: formatBytes(totalSizeBytes),
    items: rows.map((r) => ({
      jellyfinId: r.jellyfin_id,
      title: r.title,
      year: r.year,
      sizeBytes: Number(r.size_bytes) || 0,
      sizeFormatted: formatBytes(Number(r.size_bytes) || 0),
      quality: r.quality,
      hdr: r.hdr,
      filePath: formatDisplayPath(r.file_path),
      posterUrl: r.poster_url,
      webUrl: r.web_url,
      createdAt: r.created_at,
    })),
  });
});

// POST /api/jellyfin/shrink
router.post('/shrink', (req, res) => {
  const b = req.body || {};
  const jellyfinId = String(b.jellyfinId || '').trim();
  const title = String(b.title || '').trim();
  if (!jellyfinId || !title) {
    return res.status(400).json({ error: 'jellyfinId und title sind erforderlich.' });
  }

  db.prepare(
    `INSERT INTO jellyfin_shrink (
      jellyfin_id, title, year, size_bytes, quality, hdr, file_path, poster_url, web_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(jellyfin_id) DO UPDATE SET
      title = excluded.title,
      year = excluded.year,
      size_bytes = excluded.size_bytes,
      quality = excluded.quality,
      hdr = excluded.hdr,
      file_path = excluded.file_path,
      poster_url = excluded.poster_url,
      web_url = excluded.web_url`
  ).run(
    jellyfinId,
    title,
    b.year ? Number(b.year) : null,
    Number(b.sizeBytes) || 0,
    b.quality || null,
    b.hdr || null,
    b.filePath || null,
    b.posterUrl || null,
    b.webUrl || null
  );

  res.status(201).json({ ok: true, jellyfinId });
});

// POST /api/jellyfin/reveal  -> versucht Pfad im macOS Finder zu öffnen (wenn /Volumes/UHD gemountet)
// Liefert sonst die passende SMB-URL für den Finder zurück.
router.post('/reveal', (req, res) => {
  const rawPath = String(req.body?.path || '').trim();
  if (!rawPath) {
    return res.status(400).json({ error: 'Kein Pfad übergeben.' });
  }

  // Sicher auf /UHD/... normalisieren und Path-Traversal verbieten
  const displayPath = formatDisplayPath(rawPath) || '';
  if (!displayPath.startsWith('/UHD/') && displayPath !== '/UHD') {
    return res.status(400).json({ error: 'Pfad liegt nicht unter /UHD/.' });
  }
  const normalized = path.posix.normalize(displayPath);
  if (!normalized.startsWith('/UHD')) {
    return res.status(400).json({ error: 'Ungültiger Pfad.' });
  }

  const effective = getEffectiveConfig();
  let host = '192.168.99.199';
  try {
    if (effective.jellyfinUrl) host = new URL(effective.jellyfinUrl).hostname || host;
  } catch {
    // keep default host
  }

  const relative = normalized.replace(/^\/UHD\/?/, '');
  const smbPath = `smb://${host}/UHD/${relative.split('/').map(encodeURIComponent).join('/')}`;
  const smbShareRoot = `smb://${host}/UHD`;
  const macPath = path.join('/Volumes/UHD', relative);

  if (process.platform === 'darwin' && fs.existsSync(macPath)) {
    execFile('open', ['-R', macPath], (err) => {
      if (err) {
        return res.json({ opened: false, mounted: true, smbPath, smbShareRoot, macPath, displayPath: normalized });
      }
      return res.json({ opened: true, mounted: true, smbPath, smbShareRoot, macPath, displayPath: normalized });
    });
    return;
  }

  res.json({
    opened: false,
    mounted: process.platform === 'darwin' && fs.existsSync('/Volumes/UHD'),
    smbPath,
    smbShareRoot,
    macPath,
    displayPath: normalized,
  });
});

// DELETE /api/jellyfin/shrink/:jellyfinId
router.delete('/shrink/:jellyfinId', (req, res) => {
  db.prepare('DELETE FROM jellyfin_shrink WHERE jellyfin_id = ?').run(
    String(req.params.jellyfinId)
  );
  res.status(204).end();
});

export default router;
