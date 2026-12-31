import { db } from '../db.js';

const CACHE_TTL_DAYS = 7;
const TMDB_API_BASE = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'GoldyMovies/1.0',
        Accept: 'application/json',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function buildImdbUrl(imdbId) {
  return imdbId ? `https://www.imdb.com/title/${imdbId}/` : null;
}

function upgradeImdbPoster(url) {
  if (!url || url === 'N/A') return null;
  if (url.includes('media-amazon.com') && !url.includes('_V1_SX')) {
    return url.replace(/\._V1_.*?\./, '._V1_SX300.');
  }
  return url;
}

function parseRuntimeMinutes(runtimeStr) {
  if (!runtimeStr || runtimeStr === 'N/A') return null;
  const match = String(runtimeStr).match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

function parseNumber(value) {
  if (!value || value === 'N/A') return null;
  const num = Number(String(value).replace(',', '.'));
  return Number.isFinite(num) ? num : null;
}

function normalizeOmdbDetail(data) {
  return {
    imdbId: data.imdbID || null,
    imdbUrl: buildImdbUrl(data.imdbID),
    title: data.Title || '',
    year: data.Year ? Number(String(data.Year).slice(0, 4)) || null : null,
    rating: parseNumber(data.imdbRating),
    votes: data.imdbVotes && data.imdbVotes !== 'N/A' ? data.imdbVotes : null,
    runtimeMinutes: parseRuntimeMinutes(data.Runtime),
    genre: data.Genre && data.Genre !== 'N/A' ? data.Genre : null,
    director: data.Director && data.Director !== 'N/A' ? data.Director : null,
    actors: data.Actors && data.Actors !== 'N/A' ? data.Actors : null,
    plot: data.Plot && data.Plot !== 'N/A' ? data.Plot : null,
    poster: data.Poster && data.Poster !== 'N/A' ? data.Poster : null,
    rated: data.Rated && data.Rated !== 'N/A' ? data.Rated : null,
    source: 'omdb',
  };
}

function normalizeTmdbDetail(movie) {
  const imdbId = movie.external_ids?.imdb_id || movie.imdb_id || null;
  const crew = Array.isArray(movie.credits?.crew) ? movie.credits.crew : [];
  const cast = Array.isArray(movie.credits?.cast) ? movie.credits.cast : [];
  const directors = crew.filter((c) => c.job === 'Director').map((c) => c.name);
  const topActors = cast.slice(0, 5).map((a) => a.name);
  const genres = Array.isArray(movie.genres) ? movie.genres.map((g) => g.name) : [];

  return {
    imdbId,
    tmdbId: movie.id,
    imdbUrl: buildImdbUrl(imdbId),
    title: movie.title || movie.original_title || '',
    originalTitle: movie.original_title || null,
    year: movie.release_date ? Number(String(movie.release_date).slice(0, 4)) || null : null,
    rating: movie.vote_average ? Number(movie.vote_average.toFixed(1)) : null,
    votes: movie.vote_count ? movie.vote_count.toLocaleString('de-DE') : null,
    runtimeMinutes: movie.runtime || null,
    genre: genres.length ? genres.join(', ') : null,
    director: directors.length ? directors.join(', ') : null,
    actors: topActors.length ? topActors.join(', ') : null,
    plot: movie.overview || null,
    poster: movie.poster_path ? `${TMDB_IMAGE_BASE}${movie.poster_path}` : null,
    rated: null,
    source: 'tmdb',
  };
}

async function searchViaTmdb(query, tmdbApiKey) {
  const url = `${TMDB_API_BASE}/search/movie?api_key=${encodeURIComponent(tmdbApiKey)}&language=de-DE&include_adult=false&query=${encodeURIComponent(query)}`;
  const data = await fetchJsonWithTimeout(url, 8000);
  const items = Array.isArray(data?.results) ? data.results : [];

  return items.slice(0, 12).map((item) => ({
    tmdbId: item.id,
    imdbId: null,
    lookupId: `tmdb:${item.id}`,
    imdbUrl: null,
    title: item.title || item.original_title || '',
    year: item.release_date ? Number(String(item.release_date).slice(0, 4)) || null : null,
    poster: item.poster_path ? `${TMDB_IMAGE_BASE}${item.poster_path}` : null,
    actors: item.overview ? `${item.overview.slice(0, 95)}${item.overview.length > 95 ? '…' : ''}` : null,
    rating: item.vote_average ? Number(item.vote_average.toFixed(1)) : null,
    type: 'movie',
    source: 'tmdb',
  }));
}

async function getTmdbMovieById(tmdbId, tmdbApiKey) {
  const url = `${TMDB_API_BASE}/movie/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(tmdbApiKey)}&language=de-DE&append_to_response=credits,external_ids`;
  const data = await fetchJsonWithTimeout(url, 8000);
  if (!data?.id) throw new Error('Film nicht in TMDb gefunden');

  // If overview is empty in German, fetch English fallback plot
  if (!data.overview) {
    try {
      const en = await fetchJsonWithTimeout(
        `${TMDB_API_BASE}/movie/${encodeURIComponent(tmdbId)}?api_key=${encodeURIComponent(tmdbApiKey)}&language=en-US`,
        5000
      );
      if (en?.overview) data.overview = en.overview;
    } catch {
      // ignore fallback error
    }
  }

  return normalizeTmdbDetail(data);
}

async function getTmdbMovieByImdbId(imdbId, tmdbApiKey) {
  const findUrl = `${TMDB_API_BASE}/find/${encodeURIComponent(imdbId)}?api_key=${encodeURIComponent(tmdbApiKey)}&external_source=imdb_id&language=de-DE`;
  const findData = await fetchJsonWithTimeout(findUrl, 8000);
  const hit = Array.isArray(findData?.movie_results) ? findData.movie_results[0] : null;
  if (!hit?.id) return null;
  return await getTmdbMovieById(hit.id, tmdbApiKey);
}

async function searchViaSuggestionApi(query) {
  const cleaned = query.trim();
  const firstChar = cleaned[0]?.toLowerCase() || 'a';
  const safeBucket = /[a-z0-9]/.test(firstChar) ? firstChar : 'x';
  const url = `https://v3.sg.media-imdb.com/suggestion/${safeBucket}/${encodeURIComponent(cleaned)}.json`;
  const data = await fetchJsonWithTimeout(url, 8000);
  const items = Array.isArray(data?.d) ? data.d : [];

  return items
    .filter((item) => {
      if (!item?.id || !String(item.id).startsWith('tt')) return false;
      const qid = String(item.qid || '').toLowerCase();
      return !qid || qid === 'movie' || qid === 'tvmovie' || qid === 'short' || qid === 'video';
    })
    .slice(0, 12)
    .map((item) => ({
      imdbId: item.id,
      lookupId: item.id,
      imdbUrl: buildImdbUrl(item.id),
      title: item.l || '',
      year: item.y || null,
      poster: upgradeImdbPoster(item.i?.imageUrl || null),
      actors: item.s || null,
      rating: null,
      type: item.qid || 'movie',
      source: 'imdb-suggestion',
    }));
}

export async function searchImdb(query, { tmdbApiKey = '', omdbApiKey = '' } = {}) {
  const trimmed = String(query || '').trim();
  if (trimmed.length < 2) {
    return { results: [], source: 'none' };
  }

  // 1) Prefer TMDb (best German metadata, posters, runtimes, direct IMDb ID link)
  if (tmdbApiKey) {
    try {
      const results = await searchViaTmdb(trimmed, tmdbApiKey);
      return { results, source: 'tmdb' };
    } catch {
      // Fall through cleanly
    }
  }

  // 2) Next OMDb if configured
  if (omdbApiKey) {
    try {
      const url = `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbApiKey)}&type=movie&s=${encodeURIComponent(trimmed)}`;
      const data = await fetchJsonWithTimeout(url, 8000);
      if (data?.Response === 'True' && Array.isArray(data.Search)) {
        const results = data.Search.slice(0, 10).map((item) => ({
          imdbId: item.imdbID,
          lookupId: item.imdbID,
          imdbUrl: buildImdbUrl(item.imdbID),
          title: item.Title,
          year: item.Year ? Number(String(item.Year).slice(0, 4)) || null : null,
          poster: item.Poster && item.Poster !== 'N/A' ? item.Poster : null,
          actors: null,
          rating: null,
          type: item.Type || 'movie',
          source: 'omdb',
        }));
        return { results, source: 'omdb' };
      }
    } catch {
      // Fall through cleanly to IMDb suggestion endpoint
    }
  }

  // 3) Fallback: public IMDb suggestion endpoint (works without API key)
  const results = await searchViaSuggestionApi(trimmed);
  return { results, source: 'imdb-suggestion' };
}

export async function getImdbTitle(identifier, { tmdbApiKey = '', omdbApiKey = '', forceRefresh = false } = {}) {
  const raw = String(identifier || '').trim();

  // Direct TMDb ID lookup (e.g. "tmdb:693134")
  if (raw.startsWith('tmdb:')) {
    const tmdbId = raw.slice(5);
    if (!/^\d+$/.test(tmdbId)) {
      throw new Error('Ungültige TMDb-ID.');
    }
    if (!tmdbApiKey) {
      throw new Error('Kein TMDb-API-Key konfiguriert.');
    }
    const detail = await getTmdbMovieById(tmdbId, tmdbApiKey);
    if (detail.imdbId) {
      db.prepare(`
        INSERT INTO imdb_cache (imdb_id, payload, cached_at)
        VALUES (?, ?, datetime('now'))
        ON CONFLICT(imdb_id) DO UPDATE SET payload = excluded.payload, cached_at = datetime('now')
      `).run(detail.imdbId, JSON.stringify(detail));
    }
    return { ...detail, cached: false };
  }

  const normalizedId = raw;
  if (!/^tt\d+$/.test(normalizedId)) {
    throw new Error('Ungültige IMDb- oder TMDb-ID.');
  }

  if (!forceRefresh) {
    const cached = db
      .prepare(
        `SELECT payload, cached_at FROM imdb_cache
         WHERE imdb_id = ? AND datetime(cached_at, '+${CACHE_TTL_DAYS} days') > datetime('now')`
      )
      .get(normalizedId);

    if (cached) {
      const parsed = JSON.parse(cached.payload);
      const hasBestSource =
        (tmdbApiKey && parsed.source === 'tmdb') ||
        (!tmdbApiKey && omdbApiKey && parsed.source === 'omdb') ||
        (!tmdbApiKey && !omdbApiKey);
      if (hasBestSource) {
        return { ...parsed, cached: true };
      }
    }
  }

  let detail = null;

  if (tmdbApiKey) {
    try {
      detail = await getTmdbMovieByImdbId(normalizedId, tmdbApiKey);
    } catch {
      detail = null;
    }
  }

  if (!detail && omdbApiKey) {
    const url = `https://www.omdbapi.com/?apikey=${encodeURIComponent(omdbApiKey)}&i=${encodeURIComponent(normalizedId)}&plot=short`;
    const data = await fetchJsonWithTimeout(url, 8000);
    if (data?.Response === 'True') {
      detail = normalizeOmdbDetail(data);
    }
  }

  if (!detail) {
    const suggestions = await searchViaSuggestionApi(normalizedId);
    const match = suggestions.find((item) => item.imdbId === normalizedId) || suggestions[0];
    if (!match) {
      throw new Error('Titel nicht in TMDb/IMDb gefunden');
    }
    detail = {
      imdbId: match.imdbId,
      imdbUrl: buildImdbUrl(match.imdbId),
      title: match.title,
      year: match.year,
      rating: null,
      votes: null,
      runtimeMinutes: null,
      genre: null,
      director: null,
      actors: match.actors || null,
      plot: null,
      poster: match.poster || null,
      rated: null,
      source: 'imdb-suggestion',
    };
  }

  db.prepare(`
    INSERT INTO imdb_cache (imdb_id, payload, cached_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(imdb_id) DO UPDATE SET payload = excluded.payload, cached_at = datetime('now')
  `).run(normalizedId, JSON.stringify(detail));

  return { ...detail, cached: false };
}

export async function getAvailablePosters({ imdbId = '', query = '', tmdbApiKey = '' } = {}) {
  if (!tmdbApiKey) {
    return { posters: [], source: 'none' };
  }

  let tmdbId = null;

  if (imdbId && /^tt\d+$/.test(String(imdbId).trim())) {
    try {
      const findUrl = `${TMDB_API_BASE}/find/${encodeURIComponent(imdbId.trim())}?api_key=${encodeURIComponent(tmdbApiKey)}&external_source=imdb_id&language=de-DE`;
      const findData = await fetchJsonWithTimeout(findUrl, 7000);
      tmdbId = findData?.movie_results?.[0]?.id || null;
    } catch {
      tmdbId = null;
    }
  }

  if (!tmdbId && query && String(query).trim().length >= 2) {
    try {
      const res = await searchViaTmdb(String(query).trim(), tmdbApiKey);
      tmdbId = res?.[0]?.tmdbId || null;
    } catch {
      tmdbId = null;
    }
  }

  if (!tmdbId) {
    return { posters: [], source: 'tmdb' };
  }

  const imgUrl = `${TMDB_API_BASE}/movie/${tmdbId}/images?api_key=${encodeURIComponent(tmdbApiKey)}&include_image_language=de,en,null`;
  const data = await fetchJsonWithTimeout(imgUrl, 8000);
  const raw = Array.isArray(data?.posters) ? data.posters : [];

  // Deutsche Poster zuerst, dann englische / sprachneutrale, nach Bewertung sortiert
  const sorted = [...raw].sort((a, b) => {
    const langRank = (l) => (l === 'de' ? 0 : l === 'en' ? 1 : 2);
    return langRank(a.iso_639_1) - langRank(b.iso_639_1) || (b.vote_average || 0) - (a.vote_average || 0);
  });

  const seen = new Set();
  const posters = [];
  for (const p of sorted) {
    if (!p?.file_path || seen.has(p.file_path)) continue;
    seen.add(p.file_path);
    posters.push({
      url: `${TMDB_IMAGE_BASE}${p.file_path}`,
      lang: p.iso_639_1 || 'neutral',
      width: p.width || null,
      height: p.height || null,
    });
    if (posters.length >= 24) break;
  }

  return { posters, source: 'tmdb' };
}
