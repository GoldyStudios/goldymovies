import { Router } from 'express';
import { getEffectiveConfig } from '../db.js';
import {
  findJellyfinDuplicateMovies,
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

export default router;
