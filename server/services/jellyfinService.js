import { db, getShrinkIds, getWatchOnceIds } from '../db.js';

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'Unbekannt';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[idx]}`;
}

function resolveQualityBadge(videoStream) {
  if (!videoStream) return 'Unbekannt';
  const width = Number(videoStream.Width) || 0;
  const height = Number(videoStream.Height) || 0;
  if (width >= 3800 || height >= 2000) return '4K UHD';
  if (width >= 1900 || height >= 1000) return '1080p';
  if (width >= 1200 || height >= 700) return '720p';
  if (width >= 900 || height >= 500) return '576p';
  if (width > 0 || height > 0) return `${height || width}p`;
  return 'Unbekannt';
}

function resolveHdrLabel(videoStream) {
  if (!videoStream) return null;
  const rangeType = String(videoStream.VideoRangeType || '').toUpperCase();
  const range = String(videoStream.VideoRange || '').toUpperCase();
  const title = String(videoStream.DisplayTitle || '').toUpperCase();

  if (rangeType.includes('DOVI') || title.includes('DOLBY VISION')) return 'Dolby Vision';
  if (rangeType.includes('HDR10PLUS')) return 'HDR10+';
  if (rangeType.includes('HDR10') || range === 'HDR') return 'HDR10';
  if (rangeType.includes('HLG')) return 'HLG';
  return null;
}

function normalizeCodec(codec) {
  if (!codec) return null;
  const c = String(codec).toUpperCase();
  if (c === 'HEVC' || c === 'H265') return 'HEVC (H.265)';
  if (c === 'H264' || c === 'AVC') return 'H.264';
  if (c === 'TRUEHD') return 'TrueHD';
  if (c === 'EAC3') return 'Dolby Digital+';
  if (c === 'AC3') return 'Dolby Digital';
  if (c === 'DTS') return 'DTS';
  return c;
}

function formatAudioTracks(streams) {
  return streams
    .filter((s) => s.Type === 'Audio')
    .slice(0, 6)
    .map((s) => {
      const lang = s.Language ? String(s.Language).toUpperCase() : null;
      const codec = normalizeCodec(s.Profile && /MA|ATMOS/i.test(s.Profile) ? s.Profile : s.Codec);
      const layout = s.ChannelLayout || (s.Channels ? `${s.Channels}ch` : null);
      return {
        label: [codec, layout, lang ? `(${lang})` : null].filter(Boolean).join(' '),
        language: lang,
        codec,
        channels: s.Channels || null,
        isDefault: Boolean(s.IsDefault),
      };
    });
}

function findLocalMatch(imdbId, title, year) {
  if (imdbId) {
    const byImdb = db
      .prepare('SELECT id, list_type, format, title FROM movies WHERE imdb_id = ? LIMIT 1')
      .get(imdbId);
    if (byImdb) return byImdb;

    const byBoxImdb = db
      .prepare(
        `SELECT m.id, m.list_type, m.format, m.title, bi.title AS item_title
         FROM boxset_items bi
         JOIN movies m ON m.id = bi.boxset_id
         WHERE bi.imdb_id = ? LIMIT 1`
      )
      .get(imdbId);
    if (byBoxImdb) {
      return { ...byBoxImdb, boxsetTitle: byBoxImdb.title };
    }
  }

  if (title) {
    const normalized = title.trim().toLowerCase();
    const byTitle = db
      .prepare(
        `SELECT id, list_type, format, title FROM movies
         WHERE lower(title) = ? ${year ? 'AND (year = ? OR year IS NULL)' : ''}
         LIMIT 1`
      )
      .get(...(year ? [normalized, Number(year)] : [normalized]));
    if (byTitle) return byTitle;

    const byBoxTitle = db
      .prepare(
        `SELECT m.id, m.list_type, m.format, m.title, bi.title AS item_title
         FROM boxset_items bi
         JOIN movies m ON m.id = bi.boxset_id
         WHERE lower(bi.title) = ? LIMIT 1`
      )
      .get(normalized);
    if (byBoxTitle) {
      return { ...byBoxTitle, boxsetTitle: byBoxTitle.title };
    }
  }

  return null;
}

function buildHeaders(apiKey) {
  return {
    Accept: 'application/json',
    'X-Emby-Token': apiKey,
    Authorization: `MediaBrowser Client="GoldyMovies", Device="Dashboard", DeviceId="goldymovies-web", Version="1.0.0", Token="${apiKey}"`,
  };
}

// Strikter Read-Only-Zugriff: es werden ausschließlich HTTP-GET-Anfragen an Jellyfin gesendet.
async function jellyfinFetch(url, apiKey = '', timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: controller.signal,
      headers: apiKey ? buildHeaders(apiKey) : { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Jellyfin HTTP ${res.status}: ${res.statusText}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export function formatDisplayPath(filePath) {
  if (!filePath) return null;
  return String(filePath).replace(/^\/?mnt\/nas-jelly(?:fin)?(?=\/|$)/i, '/UHD');
}

function mapJellyfinItem(item, jellyfinUrl) {
  const mediaSource = Array.isArray(item.MediaSources) ? item.MediaSources[0] : null;
  const streams = Array.isArray(mediaSource?.MediaStreams)
    ? mediaSource.MediaStreams
    : Array.isArray(item.MediaStreams)
      ? item.MediaStreams
      : [];

  const videoStream = streams.find((s) => s.Type === 'Video') || null;
  const audioTracks = formatAudioTracks(streams);

  const fileSizeBytes = Number(mediaSource?.Size) || 0;
  const filePath = formatDisplayPath(item.Path || mediaSource?.Path || null);
  const bitrateMbps = videoStream?.BitRate
    ? Number((videoStream.BitRate / 1_000_000).toFixed(1))
    : mediaSource?.Bitrate
      ? Number((mediaSource.Bitrate / 1_000_000).toFixed(1))
      : null;

  const imdbId = item.ProviderIds?.Imdb || null;
  const runtimeMinutes = item.RunTimeTicks ? Math.round(item.RunTimeTicks / 600_000_000) : null;
  const localMatch = findLocalMatch(imdbId, item.Name, item.ProductionYear);

  const posterUrl = item.ImageTags?.Primary
    ? `${jellyfinUrl}/Items/${item.Id}/Images/Primary?maxWidth=300&quality=88`
    : null;

  return {
    id: item.Id,
    title: item.Name,
    originalTitle: item.OriginalTitle || null,
    year: item.ProductionYear || null,
    imdbId,
    imdbUrl: imdbId ? `https://www.imdb.com/title/${imdbId}/` : null,
    communityRating: item.CommunityRating ? Number(item.CommunityRating.toFixed(1)) : null,
    runtimeMinutes,
    overview: item.Overview || null,
    posterUrl,
    webUrl: `${jellyfinUrl}/web/index.html#!/details?id=${item.Id}`,
    file: {
      sizeBytes: fileSizeBytes,
      sizeFormatted: formatBytes(fileSizeBytes),
      path: filePath,
      container: (mediaSource?.Container || item.Container || '').toUpperCase() || null,
      bitrateMbps,
    },
    quality: {
      badge: resolveQualityBadge(videoStream),
      resolution:
        videoStream?.Width && videoStream?.Height
          ? `${videoStream.Width} × ${videoStream.Height}`
          : null,
      videoCodec: normalizeCodec(videoStream?.Codec),
      hdr: resolveHdrLabel(videoStream),
      frameRate: videoStream?.RealFrameRate
        ? `${Number(videoStream.RealFrameRate.toFixed(2))} fps`
        : null,
      audioTracks,
    },
    localStatus: localMatch
      ? {
          id: localMatch.id,
          listType: localMatch.list_type,
          format: localMatch.format,
          boxsetTitle: localMatch.boxsetTitle || null,
        }
      : null,
  };
}

export async function getJellyfinStatus({ jellyfinUrl, jellyfinApiKey }) {
  if (!jellyfinUrl) {
    return { configured: false, reachable: false, message: 'Keine Jellyfin-URL konfiguriert.' };
  }

  try {
    const publicInfo = await jellyfinFetch(`${jellyfinUrl}/System/Info/Public`, '', 5000);
    if (!jellyfinApiKey) {
      return {
        configured: false,
        reachable: true,
        serverName: publicInfo.ServerName || 'Jellyfin',
        version: publicInfo.Version || null,
        message: 'Server erreichbar, aber kein API-Key hinterlegt.',
      };
    }

    // Verify API key by fetching a lightweight movie count
    const countRes = await jellyfinFetch(
      `${jellyfinUrl}/Items?Recursive=true&IncludeItemTypes=Movie&Limit=0`,
      jellyfinApiKey,
      5000
    );

    return {
      configured: true,
      reachable: true,
      authenticated: true,
      serverName: publicInfo.ServerName || 'Jellyfin',
      version: publicInfo.Version || null,
      movieCount: Number(countRes.TotalRecordCount) || 0,
      webUrl: `${jellyfinUrl}/web/index.html`,
      message: 'Verbunden',
    };
  } catch (err) {
    return {
      configured: Boolean(jellyfinUrl && jellyfinApiKey),
      reachable: false,
      authenticated: false,
      message: err.message || 'Verbindung zu Jellyfin fehlgeschlagen.',
    };
  }
}

// Kurzer In-Memory-Cache (60s), damit Sortieren/Filtern nach Größe blitzschnell ist
// und Jellyfin nur mit minimalen Read-Only GET-Anfragen belastet wird.
let libraryCache = {
  key: '',
  fetchedAt: 0,
  items: [],
};
const LIBRARY_CACHE_TTL_MS = 60_000;

async function fetchAllJellyfinMovies({ jellyfinUrl, jellyfinApiKey }, forceRefresh = false) {
  const cacheKey = `${jellyfinUrl}|${jellyfinApiKey.slice(-6)}`;
  const now = Date.now();
  if (
    !forceRefresh &&
    libraryCache.key === cacheKey &&
    libraryCache.items.length > 0 &&
    now - libraryCache.fetchedAt < LIBRARY_CACHE_TTL_MS
  ) {
    return libraryCache.items;
  }

  const params = new URLSearchParams({
    Recursive: 'true',
    IncludeItemTypes: 'Movie',
    Fields: 'Path,MediaSources,MediaStreams,ProviderIds,Overview,ProductionYear,RunTimeTicks,CommunityRating,OriginalTitle,DateCreated',
    SortBy: 'DateCreated',
    SortOrder: 'Descending',
  });

  const data = await jellyfinFetch(`${jellyfinUrl}/Items?${params.toString()}`, jellyfinApiKey, 20000);
  const rawItems = Array.isArray(data?.Items) ? data.Items : [];
  const watchOnceIds = getWatchOnceIds();
  const shrinkIds = getShrinkIds();
  const mapped = rawItems.map((item) => ({
    ...mapJellyfinItem(item, jellyfinUrl),
    dateCreated: item.DateCreated || '',
    isWatchOnce: watchOnceIds.has(item.Id),
    isShrink: shrinkIds.has(item.Id),
  }));

  libraryCache = {
    key: cacheKey,
    fetchedAt: now,
    items: mapped,
  };

  return mapped;
}

const GB = 1024 * 1024 * 1024;

function matchesSizeFilter(sizeBytes, sizeFilter) {
  if (!sizeFilter || sizeFilter === 'all') return true;
  if (sizeFilter === 'gt50') return sizeBytes >= 50 * GB;
  if (sizeFilter === 'gt20') return sizeBytes >= 20 * GB;
  if (sizeFilter === '10to20') return sizeBytes >= 10 * GB && sizeBytes < 20 * GB;
  if (sizeFilter === 'lt10') return sizeBytes > 0 && sizeBytes < 10 * GB;
  return true;
}

export async function searchJellyfinMovies(
  query,
  { jellyfinUrl, jellyfinApiKey },
  { limit = 60, sizeFilter = 'all', quality = 'all', sort = 'recent', ownedOnly = false, refresh = false } = {}
) {
  if (!jellyfinUrl || !jellyfinApiKey) {
    throw new Error('Jellyfin ist nicht konfiguriert. Bitte URL und API-Key in den Einstellungen hinterlegen.');
  }

  const allItems = await fetchAllJellyfinMovies({ jellyfinUrl, jellyfinApiKey }, refresh);

  const totalSizeBytes = allItems.reduce((sum, item) => sum + (item.file?.sizeBytes || 0), 0);
  const uhdCount = allItems.filter((item) => item.quality?.badge === '4K UHD').length;

  const q = String(query || '').trim().toLowerCase();
  const filtered = allItems.filter((item) => {
    if (q) {
      const hay = [
        item.title,
        item.originalTitle,
        item.imdbId,
        item.file?.path,
        item.year ? String(item.year) : '',
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    if (!matchesSizeFilter(item.file?.sizeBytes || 0, sizeFilter)) {
      return false;
    }

    if (quality && quality !== 'all' && item.quality?.badge !== quality) {
      return false;
    }

    if (ownedOnly && item.localStatus?.listType !== 'collection') {
      return false;
    }

    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case 'size_desc':
        return (b.file?.sizeBytes || 0) - (a.file?.sizeBytes || 0);
      case 'size_asc':
        return (a.file?.sizeBytes || 0) - (b.file?.sizeBytes || 0);
      case 'title_asc':
        return (a.title || '').localeCompare(b.title || '', 'de');
      case 'year_desc':
        return (b.year || 0) - (a.year || 0) || (a.title || '').localeCompare(b.title || '', 'de');
      case 'recent':
      default:
        return (b.dateCreated || '').localeCompare(a.dateCreated || '');
    }
  });

  const filteredSizeBytes = sorted.reduce((sum, item) => sum + (item.file?.sizeBytes || 0), 0);
  const finalLimit = Math.min(Math.max(Number(limit) || 60, 1), 500);

  const watchOnceIds = getWatchOnceIds();
  const shrinkIds = getShrinkIds();

  return {
    total: sorted.length,
    libraryTotal: allItems.length,
    totalSizeBytes,
    totalSizeFormatted: formatBytes(totalSizeBytes),
    filteredSizeBytes,
    filteredSizeFormatted: formatBytes(filteredSizeBytes),
    uhdCount,
    items: sorted.slice(0, finalLimit).map((item) => ({
      ...item,
      isWatchOnce: watchOnceIds.has(item.id),
      isShrink: shrinkIds.has(item.id),
    })),
  };
}

// Cache für Serien inkl. Staffel-/Folgen-Größenaggregation (strikt Read-Only GET)
let seriesCache = {
  key: '',
  fetchedAt: 0,
  items: [],
  totalEpisodes: 0,
  totalSizeBytes: 0,
};

async function fetchAllJellyfinSeries({ jellyfinUrl, jellyfinApiKey }, forceRefresh = false) {
  const cacheKey = `${jellyfinUrl}|${jellyfinApiKey.slice(-6)}`;
  const now = Date.now();
  if (
    !forceRefresh &&
    seriesCache.key === cacheKey &&
    seriesCache.items.length > 0 &&
    now - seriesCache.fetchedAt < LIBRARY_CACHE_TTL_MS
  ) {
    return seriesCache;
  }

  const seriesParams = new URLSearchParams({
    Recursive: 'true',
    IncludeItemTypes: 'Series',
    Fields: 'Path,ProviderIds,ProductionYear,CommunityRating,DateCreated',
    SortBy: 'SortName',
    SortOrder: 'Ascending',
  });

  const episodeParams = new URLSearchParams({
    Recursive: 'true',
    IncludeItemTypes: 'Episode',
    Fields: 'Path,MediaSources,SeriesId,SeriesName,SeasonId,SeasonName,ParentIndexNumber,IndexNumber',
  });

  const [seriesRes, episodesRes] = await Promise.all([
    jellyfinFetch(`${jellyfinUrl}/Items?${seriesParams.toString()}`, jellyfinApiKey, 20000),
    jellyfinFetch(`${jellyfinUrl}/Items?${episodeParams.toString()}`, jellyfinApiKey, 30000),
  ]);

  const seriesList = Array.isArray(seriesRes?.Items) ? seriesRes.Items : [];
  const episodes = Array.isArray(episodesRes?.Items) ? episodesRes.Items : [];

  const seriesMap = new Map();
  for (const s of seriesList) {
    const imdbId = s.ProviderIds?.Imdb || null;
    seriesMap.set(s.Id, {
      id: s.Id,
      title: s.Name,
      year: s.ProductionYear || null,
      imdbId,
      imdbUrl: imdbId ? `https://www.imdb.com/title/${imdbId}/` : null,
      communityRating: s.CommunityRating ? Number(s.CommunityRating.toFixed(1)) : null,
      path: formatDisplayPath(s.Path || null),
      posterUrl: s.ImageTags?.Primary
        ? `${jellyfinUrl}/Items/${s.Id}/Images/Primary?maxWidth=300&quality=88`
        : null,
      webUrl: `${jellyfinUrl}/web/index.html#!/details?id=${s.Id}`,
      dateCreated: s.DateCreated || '',
      totalSizeBytes: 0,
      episodeCount: 0,
      seasonsMap: new Map(),
    });
  }

  let grandTotalBytes = 0;

  for (const ep of episodes) {
    const series = seriesMap.get(ep.SeriesId);
    if (!series) continue;

    const mediaSource = Array.isArray(ep.MediaSources) ? ep.MediaSources[0] : null;
    const epSize = Number(mediaSource?.Size) || 0;

    series.totalSizeBytes += epSize;
    series.episodeCount += 1;
    grandTotalBytes += epSize;

    const seasonNum =
      ep.ParentIndexNumber !== undefined && ep.ParentIndexNumber !== null
        ? Number(ep.ParentIndexNumber)
        : -1;
    // Nach Staffelnummer gruppieren, damit geteilte Release-Ordner sauber zu einer Staffel summiert werden
    const seasonKey = `season-${seasonNum}`;
    const seasonLabel =
      seasonNum === 0 ? 'Specials' : seasonNum > 0 ? `Staffel ${seasonNum}` : ep.SeasonName || 'Ohne Staffel';

    if (!series.seasonsMap.has(seasonKey)) {
      series.seasonsMap.set(seasonKey, {
        id: ep.SeasonId || seasonKey,
        seasonNumber: seasonNum,
        name: seasonLabel,
        episodeCount: 0,
        sizeBytes: 0,
        largestEpisodeBytes: 0,
        largestEpisodeLabel: null,
        webUrl: ep.SeasonId
          ? `${jellyfinUrl}/web/index.html#!/details?id=${ep.SeasonId}`
          : series.webUrl,
      });
    }

    const season = series.seasonsMap.get(seasonKey);
    season.episodeCount += 1;
    season.sizeBytes += epSize;
    if (epSize > season.largestEpisodeBytes) {
      season.largestEpisodeBytes = epSize;
      season.largestEpisodeLabel = ep.IndexNumber
        ? `F${ep.IndexNumber}`
        : ep.Name || null;
    }
  }

  const mapped = Array.from(seriesMap.values()).map((s) => {
    const seasons = Array.from(s.seasonsMap.values())
      .sort((a, b) => {
        if (a.seasonNumber === 0 && b.seasonNumber > 0) return 1;
        if (b.seasonNumber === 0 && a.seasonNumber > 0) return -1;
        return a.seasonNumber - b.seasonNumber;
      })
      .map((st) => ({
        ...st,
        sizeFormatted: formatBytes(st.sizeBytes),
        avgSizeFormatted: st.episodeCount > 0 ? formatBytes(Math.round(st.sizeBytes / st.episodeCount)) : '—',
        largestEpisodeFormatted: st.largestEpisodeBytes > 0 ? formatBytes(st.largestEpisodeBytes) : null,
      }));

    return {
      id: s.id,
      title: s.title,
      year: s.year,
      imdbId: s.imdbId,
      imdbUrl: s.imdbUrl,
      communityRating: s.communityRating,
      path: s.path,
      posterUrl: s.posterUrl,
      webUrl: s.webUrl,
      dateCreated: s.dateCreated,
      totalSizeBytes: s.totalSizeBytes,
      totalSizeFormatted: formatBytes(s.totalSizeBytes),
      episodeCount: s.episodeCount,
      seasonCount: seasons.length,
      seasons,
    };
  });

  seriesCache = {
    key: cacheKey,
    fetchedAt: now,
    items: mapped,
    totalEpisodes: episodes.length,
    totalSizeBytes: grandTotalBytes,
  };

  return seriesCache;
}

export async function searchJellyfinSeries(
  query,
  { jellyfinUrl, jellyfinApiKey },
  { limit = 100, sort = 'size_desc', refresh = false } = {}
) {
  if (!jellyfinUrl || !jellyfinApiKey) {
    throw new Error('Jellyfin ist nicht konfiguriert. Bitte URL und API-Key in den Einstellungen hinterlegen.');
  }

  const cache = await fetchAllJellyfinSeries({ jellyfinUrl, jellyfinApiKey }, refresh);
  const q = String(query || '').trim().toLowerCase();

  const filtered = q
    ? cache.items.filter((s) => {
        const hay = [s.title, s.path, s.imdbId, s.year ? String(s.year) : '']
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
    : cache.items;

  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case 'size_asc':
        return a.totalSizeBytes - b.totalSizeBytes;
      case 'episodes_desc':
        return b.episodeCount - a.episodeCount;
      case 'title_asc':
        return (a.title || '').localeCompare(b.title || '', 'de');
      case 'size_desc':
      default:
        return b.totalSizeBytes - a.totalSizeBytes;
    }
  });

  const filteredSizeBytes = sorted.reduce((sum, s) => sum + s.totalSizeBytes, 0);
  const finalLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);

  return {
    total: sorted.length,
    libraryTotal: cache.items.length,
    totalEpisodes: cache.totalEpisodes,
    totalSizeBytes: cache.totalSizeBytes,
    totalSizeFormatted: formatBytes(cache.totalSizeBytes),
    filteredSizeBytes,
    filteredSizeFormatted: formatBytes(filteredSizeBytes),
    items: sorted.slice(0, finalLimit),
  };
}

export async function findJellyfinDuplicateMovies(
  { jellyfinUrl, jellyfinApiKey },
  { refresh = false } = {}
) {
  if (!jellyfinUrl || !jellyfinApiKey) {
    throw new Error('Jellyfin ist nicht konfiguriert. Bitte URL und API-Key in den Einstellungen hinterlegen.');
  }

  const allItems = await fetchAllJellyfinMovies({ jellyfinUrl, jellyfinApiKey }, refresh);

  const groupsMap = new Map();
  for (const item of allItems) {
    const key = item.imdbId
      ? `imdb:${item.imdbId}`
      : `title:${String(item.title || '').trim().toLowerCase()}|${item.year || ''}`;

    if (!groupsMap.has(key)) {
      groupsMap.set(key, []);
    }
    groupsMap.get(key).push(item);
  }

  const groups = [];
  let totalDuplicateFiles = 0;
  let totalReclaimableBytes = 0;

  for (const [key, items] of groupsMap.entries()) {
    if (items.length < 2) continue;

    const sortedItems = [...items].sort((a, b) => (b.file?.sizeBytes || 0) - (a.file?.sizeBytes || 0));
    const totalBytes = sortedItems.reduce((sum, it) => sum + (it.file?.sizeBytes || 0), 0);
    const largestBytes = sortedItems[0]?.file?.sizeBytes || 0;
    const reclaimableBytes = Math.max(0, totalBytes - largestBytes);

    totalDuplicateFiles += sortedItems.length;
    totalReclaimableBytes += reclaimableBytes;

    groups.push({
      key,
      title: sortedItems[0].title,
      year: sortedItems[0].year,
      imdbId: sortedItems[0].imdbId,
      imdbUrl: sortedItems[0].imdbUrl,
      posterUrl: sortedItems[0].posterUrl,
      count: sortedItems.length,
      totalSizeBytes: totalBytes,
      totalSizeFormatted: formatBytes(totalBytes),
      reclaimableSizeBytes: reclaimableBytes,
      reclaimableSizeFormatted: formatBytes(reclaimableBytes),
      items: sortedItems,
    });
  }

  groups.sort((a, b) => b.reclaimableSizeBytes - a.reclaimableSizeBytes || b.totalSizeBytes - a.totalSizeBytes);

  return {
    groupCount: groups.length,
    duplicateFileCount: totalDuplicateFiles,
    totalReclaimableBytes,
    totalReclaimableFormatted: formatBytes(totalReclaimableBytes),
    groups,
  };
}
