const JSON_HEADERS = { 'Content-Type': 'application/json' };

async function request(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? JSON_HEADERS : {}),
      ...(options.headers || {}),
    },
  });

  if (res.status === 204) return null;

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(data?.error || `Fehler (${res.status})`);
    error.status = res.status;
    error.data = data;
    throw error;
  }
  return data;
}

export const api = {
  getStats: () => request('/api/stats'),

  getMovies: ({ listType, search, format, sort } = {}) => {
    const params = new URLSearchParams();
    if (listType) params.set('listType', listType);
    if (search) params.set('search', search);
    if (format && format !== 'all') params.set('format', format);
    if (sort) params.set('sort', sort);
    return request(`/api/movies?${params.toString()}`);
  },

  createMovie: (payload) =>
    request('/api/movies', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateMovie: (id, payload) =>
    request(`/api/movies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  moveMovie: (id, listType) =>
    request(`/api/movies/${id}/move`, {
      method: 'POST',
      body: JSON.stringify({ listType }),
    }),

  refreshMovieImdb: (id) =>
    request(`/api/movies/${id}/refresh-imdb`, {
      method: 'POST',
    }),

  deleteMovie: (id) =>
    request(`/api/movies/${id}`, {
      method: 'DELETE',
    }),

  addBoxsetItem: (boxsetId, payload) =>
    request(`/api/movies/${boxsetId}/items`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeBoxsetItem: (boxsetId, itemId) =>
    request(`/api/movies/${boxsetId}/items/${itemId}`, {
      method: 'DELETE',
    }),

  convertToBoxset: (id) =>
    request(`/api/movies/${id}/convert-to-boxset`, {
      method: 'POST',
    }),

  reorderBoxsetItems: (boxsetId, itemIds) =>
    request(`/api/movies/${boxsetId}/items/reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ itemIds }),
    }),

  checkDuplicate: ({ imdbId = '', title = '', year = '' } = {}) => {
    const params = new URLSearchParams();
    if (imdbId) params.set('imdbId', imdbId);
    if (title) params.set('title', title);
    if (year) params.set('year', String(year));
    return request(`/api/movies/check-duplicate?${params.toString()}`);
  },

  searchImdb: (query) => request(`/api/imdb/search?q=${encodeURIComponent(query)}`),

  getImdbTitle: (imdbId, refresh = false) =>
    request(`/api/imdb/title/${encodeURIComponent(imdbId)}${refresh ? '?refresh=1' : ''}`),

  getImdbPosters: ({ imdbId = '', q = '', imdbIds = [] } = {}) => {
    const params = new URLSearchParams();
    if (imdbId) params.set('imdbId', imdbId);
    if (q) params.set('q', q);
    if (imdbIds?.length) params.set('imdbIds', imdbIds.join(','));
    return request(`/api/imdb/posters?${params.toString()}`);
  },

  getJellyfinStatus: () => request('/api/jellyfin/status'),

  searchJellyfin: ({ q = '', sizeFilter = 'all', quality = 'all', sort = 'recent', ownedOnly = false, limit = 60, refresh = false } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (sizeFilter && sizeFilter !== 'all') params.set('sizeFilter', sizeFilter);
    if (quality && quality !== 'all') params.set('quality', quality);
    if (sort) params.set('sort', sort);
    if (ownedOnly) params.set('ownedOnly', '1');
    if (limit) params.set('limit', String(limit));
    if (refresh) params.set('refresh', '1');
    return request(`/api/jellyfin/search?${params.toString()}`);
  },

  searchJellyfinSeries: ({ q = '', sort = 'size_desc', limit = 100, refresh = false } = {}) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (sort) params.set('sort', sort);
    if (limit) params.set('limit', String(limit));
    if (refresh) params.set('refresh', '1');
    return request(`/api/jellyfin/series?${params.toString()}`);
  },

  getJellyfinDuplicates: (refresh = false) =>
    request(`/api/jellyfin/duplicates${refresh ? '?refresh=1' : ''}`),

  getJellyfinWatchOnce: () => request('/api/jellyfin/watch-once'),

  addJellyfinWatchOnce: (payload) =>
    request('/api/jellyfin/watch-once', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeJellyfinWatchOnce: (jellyfinId) =>
    request(`/api/jellyfin/watch-once/${encodeURIComponent(jellyfinId)}`, {
      method: 'DELETE',
    }),

  getJellyfinShrink: () => request('/api/jellyfin/shrink'),

  addJellyfinShrink: (payload) =>
    request('/api/jellyfin/shrink', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  removeJellyfinShrink: (jellyfinId) =>
    request(`/api/jellyfin/shrink/${encodeURIComponent(jellyfinId)}`, {
      method: 'DELETE',
    }),

  revealInFinder: (filePath) =>
    request('/api/jellyfin/reveal', {
      method: 'POST',
      body: JSON.stringify({ path: filePath }),
    }),

  getSettings: () => request('/api/settings'),

  saveSettings: (payload) =>
    request('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testDiscordWebhook: (payload = {}) =>
    request('/api/settings/discord/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSystemVersion: (refresh = false) =>
    request(`/api/system/version${refresh ? '?refresh=1' : ''}`),

  getBackups: () => request('/api/system/backups'),

  createBackup: () =>
    request('/api/system/backups', {
      method: 'POST',
    }),

  uploadBackup: async (file) => {
    const buf = await file.arrayBuffer();
    const res = await fetch('/api/system/backups/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: buf,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(data?.error || `Fehler (${res.status})`);
    }
    return data;
  },

  restoreBackup: (filename) =>
    request(`/api/system/backups/${encodeURIComponent(filename)}/restore`, {
      method: 'POST',
    }),

  runMigrations: () =>
    request('/api/system/migrate', {
      method: 'POST',
    }),

  runUpdate: () =>
    request('/api/system/update', {
      method: 'POST',
    }),

  sendDiscordBackup: (panelUrl = '') =>
    request('/api/system/backup/discord', {
      method: 'POST',
      body: JSON.stringify({ panelUrl }),
    }),
};
