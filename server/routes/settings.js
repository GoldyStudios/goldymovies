import { Router } from 'express';
import { getEffectiveConfig, setSetting } from '../db.js';
import { getJellyfinStatus } from '../services/jellyfinService.js';

const router = Router();

function maskSecret(secret) {
  if (!secret) return '';
  if (secret.length <= 6) return '••••••';
  return `${secret.slice(0, 3)}••••${secret.slice(-3)}`;
}

function buildResponse(effective, extra = {}) {
  return {
    jellyfinUrl: effective.jellyfinUrl,
    hasJellyfinApiKey: Boolean(effective.jellyfinApiKey),
    jellyfinApiKeyMasked: maskSecret(effective.jellyfinApiKey),
    hasTmdbApiKey: Boolean(effective.tmdbApiKey),
    tmdbApiKeyMasked: maskSecret(effective.tmdbApiKey),
    hasOmdbApiKey: Boolean(effective.omdbApiKey),
    omdbApiKeyMasked: maskSecret(effective.omdbApiKey),
    jellyfinReadOnly: true,
    ...extra,
  };
}

// GET /api/settings
router.get('/', (_req, res) => {
  res.json(buildResponse(getEffectiveConfig()));
});

// PUT /api/settings
router.put('/', async (req, res) => {
  const body = req.body || {};

  if (typeof body.jellyfinUrl === 'string') {
    setSetting('jellyfin_url', body.jellyfinUrl.trim().replace(/\/+$/, ''));
  }

  if (typeof body.jellyfinApiKey === 'string' && body.jellyfinApiKey.trim()) {
    setSetting('jellyfin_api_key', body.jellyfinApiKey.trim());
  } else if (body.clearJellyfinApiKey === true) {
    setSetting('jellyfin_api_key', '');
  }

  if (typeof body.tmdbApiKey === 'string' && body.tmdbApiKey.trim()) {
    setSetting('tmdb_api_key', body.tmdbApiKey.trim());
  } else if (body.clearTmdbApiKey === true) {
    setSetting('tmdb_api_key', '');
  }

  if (typeof body.omdbApiKey === 'string' && body.omdbApiKey.trim()) {
    setSetting('omdb_api_key', body.omdbApiKey.trim());
  } else if (body.clearOmdbApiKey === true) {
    setSetting('omdb_api_key', '');
  }

  const effective = getEffectiveConfig();
  const jellyfinStatus = await getJellyfinStatus(effective);
  res.json(buildResponse(effective, { jellyfinStatus }));
});

export default router;
