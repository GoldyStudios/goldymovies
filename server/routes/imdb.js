import { Router } from 'express';
import { getEffectiveConfig } from '../db.js';
import { getAvailablePosters, getImdbTitle, searchImdb } from '../services/imdbService.js';

const router = Router();

// GET /api/imdb/search?q=...
router.get('/search', async (req, res, next) => {
  try {
    const query = String(req.query.q || '').trim();
    if (query.length < 2) {
      return res.json({ results: [], source: 'none' });
    }
    const effective = getEffectiveConfig();
    const data = await searchImdb(query, {
      tmdbApiKey: effective.tmdbApiKey,
      omdbApiKey: effective.omdbApiKey,
    });
    res.json({
      ...data,
      tmdbConfigured: Boolean(effective.tmdbApiKey),
      omdbConfigured: Boolean(effective.omdbApiKey),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/imdb/title/:imdbId (akzeptiert tt... oder tmdb:123)
router.get('/title/:imdbId', async (req, res, next) => {
  try {
    const effective = getEffectiveConfig();
    const detail = await getImdbTitle(req.params.imdbId, {
      tmdbApiKey: effective.tmdbApiKey,
      omdbApiKey: effective.omdbApiKey,
      forceRefresh: req.query.refresh === '1',
    });
    res.json({
      ...detail,
      tmdbConfigured: Boolean(effective.tmdbApiKey),
      omdbConfigured: Boolean(effective.omdbApiKey),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/imdb/posters?imdbId=&q=&imdbIds=tt1,tt2,...
router.get('/posters', async (req, res, next) => {
  try {
    const effective = getEffectiveConfig();
    const rawIds = String(req.query.imdbIds || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^tt\d+$/.test(s))
      .slice(0, 15);

    if (rawIds.length > 1) {
      const chunks = await Promise.all(
        rawIds.map(async (id) => {
          try {
            const data = await getAvailablePosters({
              imdbId: id,
              tmdbApiKey: effective.tmdbApiKey,
            });
            return (data.posters || []).slice(0, 6).map((p) => ({ ...p, imdbId: id }));
          } catch {
            return [];
          }
        })
      );

      const seen = new Set();
      const merged = [];
      for (const list of chunks) {
        for (const p of list) {
          if (seen.has(p.url)) continue;
          seen.add(p.url);
          merged.push(p);
        }
      }
      return res.json({ posters: merged, source: 'tmdb' });
    }

    const data = await getAvailablePosters({
      imdbId: rawIds[0] || String(req.query.imdbId || '').trim(),
      query: String(req.query.q || '').trim(),
      tmdbApiKey: effective.tmdbApiKey,
    });
    res.json(data);
  } catch (err) {
    next(err);
  }
});

export default router;
