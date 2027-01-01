import React, { useEffect, useState, useCallback } from 'react';
import {
  Search,
  Server,
  HardDrive,
  FolderOpen,
  Copy,
  Check,
  ExternalLink,
  Film,
  Tv,
  Layers,
  Loader2,
  Settings,
  Star,
  Sparkles,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  CopyCheck,
  Clock3,
  Trash2,
  Minimize2,
  Disc3,
  X,
} from 'lucide-react';
import { api } from '../api.js';

const SIZE_FILTERS = [
  { key: 'all', label: 'Alle Größen' },
  { key: 'gt50', label: '> 50 GB' },
  { key: 'gt20', label: '> 20 GB' },
  { key: '10to20', label: '10–20 GB' },
  { key: 'lt10', label: '< 10 GB' },
];

export function JellyfinPanel({
  initialQuery = '',
  initialMode = 'movies',
  onModeChange,
  jellyfinStatus,
  onOpenSettings,
  onNotify,
}) {
  const [mode, setMode] = useState(initialMode); // 'movies' | 'series' | 'duplicates' | 'watch-once' | 'shrink'

  useEffect(() => {
    if (initialMode && initialMode !== mode) {
      setMode(initialMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMode]);

  // Movies state
  const [query, setQuery] = useState(initialQuery);
  const [sizeFilter, setSizeFilter] = useState('all');
  const [qualityFilter, setQualityFilter] = useState('all');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [sort, setSort] = useState('size_desc');
  const [results, setResults] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    libraryTotal: 0,
    totalSizeFormatted: '—',
    filteredSizeFormatted: '—',
    uhdCount: 0,
  });

  // Series state
  const [seriesQuery, setSeriesQuery] = useState('');
  const [seriesSort, setSeriesSort] = useState('size_desc');
  const [seriesResults, setSeriesResults] = useState([]);
  const [seriesSummary, setSeriesSummary] = useState({
    total: 0,
    libraryTotal: 0,
    totalEpisodes: 0,
    totalSizeFormatted: '—',
    filteredSizeFormatted: '—',
  });
  const [expandedSeries, setExpandedSeries] = useState(() => new Set());
  const [seriesLoaded, setSeriesLoaded] = useState(false);

  // Duplicates state
  const [dupData, setDupData] = useState({
    groupCount: 0,
    duplicateFileCount: 0,
    totalReclaimableFormatted: '0 B',
    groups: [],
  });
  const [dupLoaded, setDupLoaded] = useState(false);

  // Watch-once state (lokal gespeichert, Jellyfin bleibt Read-Only)
  const [watchOnce, setWatchOnce] = useState({
    count: 0,
    uhdCount: 0,
    totalSizeFormatted: '0 B',
    items: [],
  });

  // Shrink state (lokal gespeichert, Jellyfin bleibt Read-Only)
  const [shrink, setShrink] = useState({
    count: 0,
    uhdCount: 0,
    totalSizeFormatted: '0 B',
    items: [],
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);

  const isConnected = Boolean(
    jellyfinStatus?.configured && jellyfinStatus?.reachable && jellyfinStatus?.authenticated
  );

  const runMovieSearch = useCallback(
    async ({ term = query, size = sizeFilter, quality = qualityFilter, owned = ownedOnly, order = sort, refresh = false } = {}) => {
      if (!isConnected) return;
      setLoading(true);
      setError('');
      try {
        const data = await api.searchJellyfin({
          q: term.trim(),
          sizeFilter: size,
          quality,
          ownedOnly: owned,
          sort: order,
          limit: 100,
          refresh,
        });
        setResults(data.items || []);
        setSummary({
          total: data.total ?? 0,
          libraryTotal: data.libraryTotal ?? 0,
          totalSizeFormatted: data.totalSizeFormatted || '—',
          filteredSizeFormatted: data.filteredSizeFormatted || '—',
          uhdCount: data.uhdCount ?? 0,
        });
        setHasSearched(true);
      } catch (err) {
        setError(err.message || 'Jellyfin-Suche fehlgeschlagen.');
        setResults([]);
      } finally {
        setLoading(false);
      }
    },
    [isConnected, query, sizeFilter, qualityFilter, ownedOnly, sort]
  );

  const runSeriesSearch = useCallback(
    async ({ term = seriesQuery, order = seriesSort, refresh = false } = {}) => {
      if (!isConnected) return;
      setLoading(true);
      setError('');
      try {
        const data = await api.searchJellyfinSeries({
          q: term.trim(),
          sort: order,
          limit: 100,
          refresh,
        });
        setSeriesResults(data.items || []);
        setSeriesSummary({
          total: data.total ?? 0,
          libraryTotal: data.libraryTotal ?? 0,
          totalEpisodes: data.totalEpisodes ?? 0,
          totalSizeFormatted: data.totalSizeFormatted || '—',
          filteredSizeFormatted: data.filteredSizeFormatted || '—',
        });
        setSeriesLoaded(true);
      } catch (err) {
        setError(err.message || 'Serien-Abfrage fehlgeschlagen.');
        setSeriesResults([]);
      } finally {
        setLoading(false);
      }
    },
    [isConnected, seriesQuery, seriesSort]
  );

  useEffect(() => {
    if (initialQuery) {
      setMode('movies');
      setQuery(initialQuery);
      runMovieSearch({ term: initialQuery });
    } else if (isConnected) {
      runMovieSearch({ term: '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery, isConnected]);

  const runDuplicatesCheck = useCallback(
    async (refresh = false) => {
      if (!isConnected) return;
      setLoading(true);
      setError('');
      try {
        const data = await api.getJellyfinDuplicates(refresh);
        setDupData({
          groupCount: data.groupCount ?? 0,
          duplicateFileCount: data.duplicateFileCount ?? 0,
          totalReclaimableFormatted: data.totalReclaimableFormatted || '0 B',
          groups: data.groups || [],
        });
        setDupLoaded(true);
      } catch (err) {
        setError(err.message || 'Duplikat-Prüfung fehlgeschlagen.');
        setDupData({ groupCount: 0, duplicateFileCount: 0, totalReclaimableFormatted: '0 B', groups: [] });
      } finally {
        setLoading(false);
      }
    },
    [isConnected]
  );

  const loadWatchOnce = useCallback(async () => {
    try {
      const data = await api.getJellyfinWatchOnce();
      setWatchOnce({
        count: data.count ?? 0,
        uhdCount: data.uhdCount ?? 0,
        totalSizeFormatted: data.totalSizeFormatted || '0 B',
        items: data.items || [],
      });
    } catch {
      // ignore
    }
  }, []);

  const handleToggleWatchOnce = async (item) => {
    if (item.isWatchOnce) {
      await api.removeJellyfinWatchOnce(item.id);
      setResults((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, isWatchOnce: false } : m))
      );
      onNotify?.('Von „Einmalig“ entfernt');
    } else {
      await api.addJellyfinWatchOnce({
        jellyfinId: item.id,
        title: item.title,
        year: item.year,
        sizeBytes: item.file?.sizeBytes || 0,
        quality: item.quality?.badge || null,
        hdr: item.quality?.hdr || null,
        filePath: item.file?.path || null,
        posterUrl: item.posterUrl || null,
        webUrl: item.webUrl || null,
      });
      setResults((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, isWatchOnce: true } : m))
      );
      onNotify?.('Als „Einmalig“ markiert');
    }
    loadWatchOnce();
  };

  const handleRemoveWatchOnce = async (jellyfinId) => {
    await api.removeJellyfinWatchOnce(jellyfinId);
    setResults((prev) =>
      prev.map((m) => (m.id === jellyfinId ? { ...m, isWatchOnce: false } : m))
    );
    onNotify?.('Von „Einmalig“ entfernt');
    loadWatchOnce();
  };

  const loadShrink = useCallback(async () => {
    try {
      const data = await api.getJellyfinShrink();
      setShrink({
        count: data.count ?? 0,
        uhdCount: data.uhdCount ?? 0,
        totalSizeFormatted: data.totalSizeFormatted || '0 B',
        items: data.items || [],
      });
    } catch {
      // ignore
    }
  }, []);

  const handleToggleShrink = async (item) => {
    if (item.isShrink) {
      await api.removeJellyfinShrink(item.id);
      setResults((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, isShrink: false } : m))
      );
      onNotify?.('Von „Verkleinern“ entfernt');
    } else {
      await api.addJellyfinShrink({
        jellyfinId: item.id,
        title: item.title,
        year: item.year,
        sizeBytes: item.file?.sizeBytes || 0,
        quality: item.quality?.badge || null,
        hdr: item.quality?.hdr || null,
        filePath: item.file?.path || null,
        posterUrl: item.posterUrl || null,
        webUrl: item.webUrl || null,
      });
      setResults((prev) =>
        prev.map((m) => (m.id === item.id ? { ...m, isShrink: true } : m))
      );
      onNotify?.('Zum „Verkleinern“ vorgemerkt');
    }
    loadShrink();
  };

  const handleRemoveShrink = async (jellyfinId) => {
    await api.removeJellyfinShrink(jellyfinId);
    setResults((prev) =>
      prev.map((m) => (m.id === jellyfinId ? { ...m, isShrink: false } : m))
    );
    onNotify?.('Von „Verkleinern“ entfernt');
    loadShrink();
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    onModeChange?.(nextMode);
    setError('');
    if (nextMode === 'series' && isConnected && !seriesLoaded) {
      runSeriesSearch({ term: '' });
    } else if (nextMode === 'duplicates' && isConnected && !dupLoaded) {
      runDuplicatesCheck(false);
    } else if (nextMode === 'watch-once') {
      loadWatchOnce();
    } else if (nextMode === 'shrink') {
      loadShrink();
    }
  };

  useEffect(() => {
    loadWatchOnce();
    loadShrink();
  }, [loadWatchOnce, loadShrink]);

  const toggleSeasonExpand = (id) => {
    setExpandedSeries((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopyPath = async (id, filePath) => {
    try {
      await navigator.clipboard.writeText(filePath);
      setCopiedId(id);
      onNotify?.('Pfad kopiert');
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      onNotify?.('Pfad konnte nicht kopiert werden');
    }
  };

  const handleRevealInFinder = async (id, filePath) => {
    try {
      const res = await api.revealInFinder(filePath);
      if (res.opened) {
        onNotify?.('Im Finder geöffnet');
        return;
      }
      // Falls /Volumes/UHD noch nicht gemountet ist: versuche SMB-Verbindung zu öffnen + Pfad in Zwischenablage
      if (res.smbPath) {
        window.location.href = res.smbPath;
      }
      await navigator.clipboard.writeText(filePath).catch(() => {});
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
      onNotify?.(
        res.mounted
          ? 'SMB-Link geöffnet & Pfad kopiert'
          : 'SMB-Mount angefragt & Pfad kopiert'
      );
    } catch {
      handleCopyPath(id, filePath);
    }
  };

  const isMoviesFiltered =
    Boolean(query.trim()) || sizeFilter !== 'all' || qualityFilter !== 'all' || ownedOnly;
  const isSeriesFiltered = Boolean(seriesQuery.trim());

  return (
    <div>
      <div className="page-header">
        <div className="page-title-row">
          <div className="page-title-icon">
            {mode === 'movies' ? (
              <Server size={20} />
            ) : mode === 'series' ? (
              <Tv size={20} />
            ) : mode === 'duplicates' ? (
              <CopyCheck size={20} />
            ) : mode === 'watch-once' ? (
              <Clock3 size={20} />
            ) : (
              <Minimize2 size={20} />
            )}
          </div>
          <div>
            <h1 className="page-title">Jellyfin</h1>
            <p className="page-subtitle">
              {mode === 'movies'
                ? 'Dateigröße, Speicherpfad, Qualität und Direktlink pro Film'
                : mode === 'series'
                  ? 'Gesamtgröße aller Folgen in Summe sowie aufgeschlüsselt pro Staffel'
                  : mode === 'duplicates'
                    ? 'Filme, die mehrfach auf dem Server liegen — mit Einsparpotenzial'
                    : mode === 'watch-once'
                      ? 'Filme für einmaliges Schauen — danach bereit zum Löschen auf dem Server'
                      : 'Filme mit zu großer Datei, die noch verkleinert / neu kodiert werden sollen'}
            </p>
          </div>
        </div>

        <div className="jf-header-actions">
          <div className="filter-pills jf-subtabs">
            <button
              type="button"
              className={`pill ${mode === 'movies' ? 'active' : ''}`}
              onClick={() => switchMode('movies')}
            >
              <Film size={13} /> Filme
            </button>
            <button
              type="button"
              className={`pill ${mode === 'series' ? 'active' : ''}`}
              onClick={() => switchMode('series')}
            >
              <Tv size={13} /> Serien
            </button>
            <button
              type="button"
              className={`pill ${mode === 'duplicates' ? 'active' : ''}`}
              onClick={() => switchMode('duplicates')}
            >
              <CopyCheck size={13} /> Duplikate
            </button>
            <button
              type="button"
              className={`pill ${mode === 'watch-once' ? 'active' : ''}`}
              onClick={() => switchMode('watch-once')}
            >
              <Clock3 size={13} /> Einmalig
              {watchOnce.count > 0 ? (
                <span className="tab-count" style={{ marginLeft: 2 }}>{watchOnce.count}</span>
              ) : null}
            </button>
            <button
              type="button"
              className={`pill ${mode === 'shrink' ? 'active' : ''}`}
              onClick={() => switchMode('shrink')}
            >
              <Minimize2 size={13} /> Verkleinern
              {shrink.count > 0 ? (
                <span className="tab-count" style={{ marginLeft: 2 }}>{shrink.count}</span>
              ) : null}
            </button>
          </div>

          <button
            type="button"
            className="jf-status-pill"
            onClick={onOpenSettings}
            style={{ cursor: 'pointer' }}
          >
            <span className={`status-dot ${isConnected ? 'online' : 'warn'}`} />
            {isConnected
              ? `${jellyfinStatus.serverName || 'Jellyfin'} · Nur Lesen`
              : 'Nicht verbunden'}
          </button>

          {isConnected && jellyfinStatus?.webUrl ? (
            <a
              href={jellyfinStatus.webUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary btn-sm"
              title="Jellyfin im neuen Tab öffnen"
            >
              <ExternalLink size={13} />
              Jellyfin öffnen
            </a>
          ) : null}
        </div>
      </div>

      {!isConnected ? (
        <div className="empty-state">
          <Server size={34} strokeWidth={1.5} color="var(--gold)" />
          <h3>Jellyfin verbinden</h3>
          <p>
            {jellyfinStatus?.message ||
              'Hinterlege einmalig eure Jellyfin Server-URL und einen API-Key in den Einstellungen.'}
          </p>
          <button className="btn btn-primary" type="button" onClick={onOpenSettings}>
            <Settings size={15} /> Einstellungen öffnen
          </button>
        </div>
      ) : mode === 'movies' ? (
        <>
          <section className="kpi-grid kpi-grid-3">
            <div className="kpi-card">
              <div className="kpi-icon blue">
                <HardDrive size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{summary.totalSizeFormatted}</div>
                <div className="kpi-label">Gesamtgröße aller Filme</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon green">
                <Film size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{summary.libraryTotal || jellyfinStatus.movieCount || 0}</div>
                <div className="kpi-label">Filme in Jellyfin</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon gold">
                <Sparkles size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{summary.uhdCount}</div>
                <div className="kpi-label">4K Ultra HD</div>
              </div>
            </div>
          </section>

          <form
            className="toolbar"
            onSubmit={(e) => {
              e.preventDefault();
              runMovieSearch({ term: query });
            }}
          >
            <div className="search-box">
              <Search size={15} />
              <input
                className={`input search-input ${query ? 'has-clear' : ''}`}
                placeholder="Titel, Jahr oder Pfad suchen…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => {
                    setQuery('');
                    runMovieSearch({ term: '' });
                  }}
                  aria-label="Suche leeren"
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>

            <div className="toolbar-right">
              <div className="filter-pills">
                {SIZE_FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    className={`pill ${sizeFilter === f.key ? 'active' : ''}`}
                    onClick={() => {
                      setSizeFilter(f.key);
                      runMovieSearch({ size: f.key });
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className={`pill ${ownedOnly ? 'active' : ''}`}
                style={
                  ownedOnly
                    ? { background: 'var(--gold-soft)', color: 'var(--gold)', border: '1px solid rgba(234,179,8,0.35)' }
                    : { border: '1px solid var(--border)', background: 'var(--bg)' }
                }
                onClick={() => {
                  const next = !ownedOnly;
                  setOwnedOnly(next);
                  runMovieSearch({ owned: next });
                }}
                title="Nur Jellyfin-Filme zeigen, die du bereits auf 4K UHD Disc hast"
              >
                <Disc3 size={12} /> Auf Disc
              </button>

              <select
                className="select sort-select"
                value={qualityFilter}
                onChange={(e) => {
                  setQualityFilter(e.target.value);
                  runMovieSearch({ quality: e.target.value });
                }}
                aria-label="Qualitätsfilter"
              >
                <option value="all">Alle Qualitäten</option>
                <option value="4K UHD">4K UHD</option>
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
              </select>

              <select
                className="select sort-select"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  runMovieSearch({ order: e.target.value });
                }}
                aria-label="Sortierung"
              >
                <option value="size_desc">Größe (größte zuerst)</option>
                <option value="size_asc">Größe (kleinste zuerst)</option>
                <option value="title_asc">Titel A–Z</option>
                <option value="year_desc">Jahr (neu zuerst)</option>
                <option value="recent">Zuletzt hinzugefügt</option>
              </select>

              <button
                className="btn btn-secondary btn-sm"
                type="button"
                title="Aus Jellyfin neu laden"
                onClick={() => runMovieSearch({ refresh: true })}
                disabled={loading}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} />
              </button>
            </div>
          </form>

          {error ? (
            <div className="hint-box" style={{ borderColor: 'rgba(251,113,133,0.4)', color: 'var(--rose)', marginBottom: 18 }}>
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="empty-state" style={{ padding: '48px 24px' }}>
              <Loader2 size={24} className="spin" color="var(--gold)" />
              <p>Lade Filme & Dateigrößen aus Jellyfin…</p>
            </div>
          ) : hasSearched && results.length === 0 ? (
            <div className="empty-state">
              <Film size={32} strokeWidth={1.5} />
              <h3>Keine passenden Filme gefunden</h3>
              <p>Passe Suche, Größe oder Qualitätsfilter an.</p>
            </div>
          ) : (
            <>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 12.5,
                  color: 'var(--text-muted)',
                  marginBottom: 14,
                  gap: 8,
                }}
              >
                <span>
                  {isMoviesFiltered
                    ? `${summary.total} Treffer · zusammen ${summary.filteredSizeFormatted}`
                    : `${results.length} von ${summary.libraryTotal} Filmen angezeigt`}
                </span>
                {isMoviesFiltered ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setQuery('');
                      setSizeFilter('all');
                      setQualityFilter('all');
                      setOwnedOnly(false);
                      runMovieSearch({ term: '', size: 'all', quality: 'all', owned: false });
                    }}
                  >
                    Filter zurücksetzen
                  </button>
                ) : null}
              </div>

              <div className="jf-results">
                {results.map((item) => (
                  <article key={item.id} className="jf-card">
                    <a
                      href={item.webUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="jf-poster"
                      title="In Jellyfin öffnen"
                    >
                      {item.posterUrl ? (
                        <img src={item.posterUrl} alt={item.title} loading="lazy" />
                      ) : (
                        <Film size={24} />
                      )}
                    </a>

                    <div style={{ minWidth: 0 }}>
                      <div className="jf-head">
                        <div style={{ minWidth: 0 }}>
                          <h3 className="jf-title">
                            <a
                              href={item.webUrl}
                              target="_blank"
                              rel="noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
                            >
                              {item.title}
                              <ExternalLink size={13} color="var(--text-muted)" />
                            </a>
                          </h3>
                          <div className="jf-meta-line">
                            <span>{item.year || '—'}</span>
                            {item.runtimeMinutes ? (
                              <>
                                <span className="stat-dot">·</span>
                                <span>{item.runtimeMinutes} Min.</span>
                              </>
                            ) : null}
                            {item.communityRating ? (
                              <>
                                <span className="stat-dot">·</span>
                                <span style={{ color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                  <Star size={11} fill="#eab308" color="#eab308" />
                                  {item.communityRating}
                                </span>
                              </>
                            ) : null}
                            <span className="badge badge-green">Vorhanden</span>
                            {item.localStatus ? (
                              <span
                                className={`badge ${
                                  item.localStatus.listType === 'collection'
                                    ? 'badge-gold'
                                    : 'badge-amber'
                                }`}
                              >
                                {item.localStatus.listType === 'collection'
                                  ? item.localStatus.boxsetTitle
                                    ? `In Boxset „${item.localStatus.boxsetTitle}“`
                                    : `Auch auf ${item.localStatus.format}`
                                  : 'Auf Wunschliste'}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="jf-card-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm btn-icon"
                            style={
                              item.isWatchOnce
                                ? { borderColor: 'rgba(234, 179, 8, 0.45)', color: 'var(--gold)', background: 'var(--gold-soft)' }
                                : undefined
                            }
                            onClick={() => handleToggleWatchOnce(item)}
                            title={item.isWatchOnce ? 'Von „Einmalig“ entfernen' : 'Als „Einmalig“ markieren'}
                            aria-label="Einmalig"
                          >
                            <Clock3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm btn-icon"
                            style={
                              item.isShrink
                                ? { borderColor: 'rgba(56, 189, 248, 0.45)', color: 'var(--blue)', background: 'var(--blue-soft)' }
                                : undefined
                            }
                            onClick={() => handleToggleShrink(item)}
                            title={item.isShrink ? 'Von „Verkleinern“ entfernen' : 'Zum „Verkleinern“ markieren'}
                            aria-label="Verkleinern"
                          >
                            <Minimize2 size={14} />
                          </button>
                          <a
                            href={item.webUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-primary btn-sm btn-icon"
                            title="In Jellyfin öffnen"
                            aria-label="In Jellyfin öffnen"
                          >
                            <ExternalLink size={14} />
                          </a>
                        </div>
                      </div>

                      <div className="jf-specs">
                        <div className="jf-spec">
                          <div className="jf-spec-label">
                            <HardDrive size={11} />
                            Dateigröße
                          </div>
                          <div className="jf-spec-value">{item.file.sizeFormatted}</div>
                          <div className="jf-spec-sub">
                            {[
                              item.file.container,
                              item.file.bitrateMbps ? `${item.file.bitrateMbps} Mbit/s` : null,
                            ]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </div>
                        </div>

                        <div className="jf-spec">
                          <div className="jf-spec-label">
                            <Sparkles size={11} />
                            Qualität
                          </div>
                          <div className="jf-spec-value">
                            <span
                              className={`badge ${
                                item.quality.badge === '4K UHD' ? 'badge-uhd' : 'badge-dark'
                              }`}
                            >
                              {item.quality.badge}
                            </span>
                            {item.quality.hdr ? (
                              <span className="badge badge-gold">{item.quality.hdr}</span>
                            ) : null}
                          </div>
                          <div className="jf-spec-sub">
                            {[
                              item.quality.resolution,
                              item.quality.videoCodec,
                              item.quality.frameRate,
                            ]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                          </div>
                        </div>

                        <div className="jf-spec">
                          <div className="jf-spec-label">Tonspuren</div>
                          <div className="jf-spec-value" style={{ fontSize: 12.5, fontWeight: 500 }}>
                            {item.quality.audioTracks?.[0]?.label || '—'}
                          </div>
                          {item.quality.audioTracks?.length > 1 ? (
                            <div className="jf-spec-sub">
                              +{item.quality.audioTracks.length - 1} weitere Spur
                              {item.quality.audioTracks.length - 1 > 1 ? 'en' : ''}
                            </div>
                          ) : null}
                        </div>

                        {item.file.path ? (
                          <div className="jf-path-row">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <FolderOpen size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                              <span className="jf-path" title={item.file.path}>
                                {item.file.path}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleRevealInFinder(item.id, item.file.path)}
                                title="Im Finder anzeigen (oder SMB-Share öffnen)"
                              >
                                <FolderOpen size={12} /> Finder
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm btn-icon"
                                onClick={() => handleCopyPath(item.id, item.file.path)}
                                title="Pfad kopieren"
                              >
                                {copiedId === item.id ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      ) : mode === 'series' ? (
        <>
          <section className="kpi-grid kpi-grid-3">
            <div className="kpi-card">
              <div className="kpi-icon blue">
                <HardDrive size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{seriesSummary.totalSizeFormatted}</div>
                <div className="kpi-label">Gesamtgröße aller Serien</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon violet">
                <Tv size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{seriesSummary.libraryTotal}</div>
                <div className="kpi-label">Serien in Jellyfin</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon green">
                <Layers size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{seriesSummary.totalEpisodes}</div>
                <div className="kpi-label">Folgen insgesamt</div>
              </div>
            </div>
          </section>

          <form
            className="toolbar"
            onSubmit={(e) => {
              e.preventDefault();
              runSeriesSearch({ term: seriesQuery });
            }}
          >
            <div className="search-box">
              <Search size={15} />
              <input
                className={`input search-input ${seriesQuery ? 'has-clear' : ''}`}
                placeholder="Serie oder Pfad suchen…"
                value={seriesQuery}
                onChange={(e) => setSeriesQuery(e.target.value)}
              />
              {seriesQuery ? (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => {
                    setSeriesQuery('');
                    runSeriesSearch({ term: '' });
                  }}
                  aria-label="Suche leeren"
                >
                  <X size={14} />
                </button>
              ) : null}
            </div>

            <div className="toolbar-right">
              <select
                className="select sort-select"
                value={seriesSort}
                onChange={(e) => {
                  setSeriesSort(e.target.value);
                  runSeriesSearch({ order: e.target.value });
                }}
                aria-label="Sortierung"
              >
                <option value="size_desc">Größe (größte zuerst)</option>
                <option value="size_asc">Größe (kleinste zuerst)</option>
                <option value="episodes_desc">Meiste Folgen</option>
                <option value="title_asc">Titel A–Z</option>
              </select>

              <button
                className="btn btn-secondary btn-sm"
                type="button"
                title="Aus Jellyfin neu laden"
                onClick={() => runSeriesSearch({ refresh: true })}
                disabled={loading}
              >
                <RefreshCw size={14} className={loading ? 'spin' : ''} />
              </button>
            </div>
          </form>

          {error ? (
            <div className="hint-box" style={{ borderColor: 'rgba(251,113,133,0.4)', color: 'var(--rose)', marginBottom: 18 }}>
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="empty-state" style={{ padding: '48px 24px' }}>
              <Loader2 size={24} className="spin" color="var(--gold)" />
              <p>Berechne Serien- & Staffelgrößen aus Jellyfin…</p>
            </div>
          ) : seriesResults.length === 0 ? (
            <div className="empty-state">
              <Tv size={32} strokeWidth={1.5} />
              <h3>Keine Serien gefunden</h3>
              <p>Auf Jellyfin wurden keine passenden Serien ermittelt.</p>
            </div>
          ) : (
            <>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 14 }}>
                {isSeriesFiltered
                  ? `${seriesSummary.total} Treffer · zusammen ${seriesSummary.filteredSizeFormatted}`
                  : `${seriesResults.length} Serien angezeigt`}
              </div>

              <div className="jf-results">
                {seriesResults.map((series) => {
                  const isOpen = expandedSeries.has(series.id);
                  return (
                    <article key={series.id} className="jf-card">
                      <a
                        href={series.webUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="jf-poster"
                        title="In Jellyfin öffnen"
                      >
                        {series.posterUrl ? (
                          <img src={series.posterUrl} alt={series.title} loading="lazy" />
                        ) : (
                          <Tv size={24} />
                        )}
                      </a>

                      <div style={{ minWidth: 0 }}>
                        <div className="jf-head">
                          <div style={{ minWidth: 0 }}>
                            <h3 className="jf-title">
                              <a
                                href={series.webUrl}
                                target="_blank"
                                rel="noreferrer"
                                style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
                              >
                                {series.title}
                                <ExternalLink size={13} color="var(--text-muted)" />
                              </a>
                            </h3>
                            <div className="jf-meta-line">
                              <span>{series.year || '—'}</span>
                              <span className="stat-dot">·</span>
                              <span>
                                {series.seasonCount}{' '}
                                {series.seasonCount === 1 ? 'Staffel' : 'Staffeln'}
                              </span>
                              <span className="stat-dot">·</span>
                              <span>{series.episodeCount} Folgen</span>
                              <span className="badge badge-gold">{series.totalSizeFormatted}</span>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => toggleSeasonExpand(series.id)}
                            >
                              {isOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                              Staffeln
                            </button>
                            <a
                              href={series.webUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-primary btn-sm"
                            >
                              In Jellyfin öffnen <ExternalLink size={12} />
                            </a>
                          </div>
                        </div>

                        {series.path ? (
                          <div className="jf-path-row">
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <FolderOpen size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                              <span className="jf-path" title={series.path}>
                                {series.path}
                              </span>
                            </div>
                            <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleRevealInFinder(series.id, series.path)}
                                title="Im Finder anzeigen (oder SMB-Share öffnen)"
                              >
                                <FolderOpen size={12} /> Finder
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm btn-icon"
                                onClick={() => handleCopyPath(series.id, series.path)}
                                title="Pfad kopieren"
                              >
                                {copiedId === series.id ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                              </button>
                            </div>
                          </div>
                        ) : null}

                        {isOpen && series.seasons?.length > 0 ? (
                          <div className="season-grid">
                            {series.seasons.map((season) => (
                              <a
                                key={season.id}
                                href={season.webUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="season-chip"
                                title="Staffel in Jellyfin öffnen"
                              >
                                <div style={{ minWidth: 0 }}>
                                  <div className="season-name">{season.name}</div>
                                  <div className="season-meta">
                                    {season.episodeCount}{' '}
                                    {season.episodeCount === 1 ? 'Folge' : 'Folgen'}
                                    {season.avgSizeFormatted && season.avgSizeFormatted !== '—'
                                      ? ` · Ø ${season.avgSizeFormatted}`
                                      : ''}
                                  </div>
                                  {season.largestEpisodeFormatted ? (
                                    <div className="season-meta" style={{ fontSize: 10.5 }}>
                                      Größte: {season.largestEpisodeLabel ? `${season.largestEpisodeLabel} ` : ''}
                                      ({season.largestEpisodeFormatted})
                                    </div>
                                  ) : null}
                                </div>
                                <div className="season-size">{season.sizeFormatted}</div>
                              </a>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </>
      ) : mode === 'duplicates' ? (
        <>
          <section className="kpi-grid kpi-grid-3">
            <div className="kpi-card">
              <div className="kpi-icon violet">
                <CopyCheck size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{dupData.groupCount}</div>
                <div className="kpi-label">Doppelte Filme</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon blue">
                <Film size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{dupData.duplicateFileCount}</div>
                <div className="kpi-label">Dateien gesamt</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon gold">
                <HardDrive size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{dupData.totalReclaimableFormatted}</div>
                <div className="kpi-label">Einsparpotenzial</div>
              </div>
            </div>
          </section>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
              Erkannt über gleiche IMDb-ID oder gleichen Titel + Jahr (größte Ersparnis zuerst)
            </span>
            <button
              className="btn btn-secondary btn-sm"
              type="button"
              onClick={() => runDuplicatesCheck(true)}
              disabled={loading}
            >
              <RefreshCw size={14} className={loading ? 'spin' : ''} /> Neu prüfen
            </button>
          </div>

          {error ? (
            <div className="hint-box" style={{ borderColor: 'rgba(251,113,133,0.4)', color: 'var(--rose)', marginBottom: 18 }}>
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="empty-state" style={{ padding: '48px 24px' }}>
              <Loader2 size={24} className="spin" color="var(--gold)" />
              <p>Suche nach doppelten Filmen in Jellyfin…</p>
            </div>
          ) : dupData.groups.length === 0 ? (
            <div className="empty-state">
              <Check size={32} color="#34d399" />
              <h3>Keine Duplikate gefunden</h3>
              <p>Aktuell liegt kein Film doppelt auf eurem Jellyfin-Server.</p>
            </div>
          ) : (
            <div className="jf-results">
              {dupData.groups.map((group) => (
                <article key={group.key} className="jf-card">
                  <div className="jf-poster">
                    {group.posterUrl ? (
                      <img src={group.posterUrl} alt={group.title} loading="lazy" />
                    ) : (
                      <Film size={24} />
                    )}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <div className="jf-head">
                      <div style={{ minWidth: 0 }}>
                        <h3 className="jf-title">{group.title}</h3>
                        <div className="jf-meta-line">
                          <span>{group.year || '—'}</span>
                          <span className="badge badge-amber">{group.count}× vorhanden</span>
                          <span className="badge badge-gold">
                            ~{group.reclaimableSizeFormatted} sparbar
                          </span>
                          <span style={{ color: 'var(--text-muted)' }}>
                            (gesamt {group.totalSizeFormatted})
                          </span>
                        </div>
                      </div>
                      {group.imdbUrl ? (
                        <a href={group.imdbUrl} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                          IMDb <ExternalLink size={12} />
                        </a>
                      ) : null}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {group.items.map((copy) => (
                        <div
                          key={copy.id}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                            padding: '10px 12px',
                            background: 'rgba(255,255,255,0.03)',
                            border: '1px solid var(--border)',
                            borderRadius: 10,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span className={`badge ${copy.quality.badge === '4K UHD' ? 'badge-uhd' : 'badge-dark'}`}>
                                {copy.quality.badge}
                              </span>
                              {copy.quality.hdr ? (
                                <span className="badge badge-gold">{copy.quality.hdr}</span>
                              ) : null}
                              <strong style={{ fontSize: 13.5 }}>{copy.file.sizeFormatted}</strong>
                              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                {[copy.file.container, copy.quality.videoCodec].filter(Boolean).join(' · ')}
                              </span>
                            </div>
                            <a
                              href={copy.webUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn btn-primary btn-sm"
                            >
                              In Jellyfin öffnen <ExternalLink size={12} />
                            </a>
                          </div>

                          {copy.file.path ? (
                            <div className="jf-path-row">
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                                <FolderOpen size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                                <span className="jf-path" title={copy.file.path}>
                                  {copy.file.path}
                                </span>
                              </div>
                              <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handleRevealInFinder(copy.id, copy.file.path)}
                                  title="Im Finder anzeigen (oder SMB-Share öffnen)"
                                >
                                  <FolderOpen size={12} /> Finder
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm btn-icon"
                                  onClick={() => handleCopyPath(copy.id, copy.file.path)}
                                  title="Pfad kopieren"
                                >
                                  {copiedId === copy.id ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                                </button>
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      ) : mode === 'watch-once' ? (
        <>
          <section className="kpi-grid kpi-grid-3">
            <div className="kpi-card">
              <div className="kpi-icon gold">
                <Clock3 size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{watchOnce.count}</div>
                <div className="kpi-label">Einmalig vorgemerkt</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon blue">
                <HardDrive size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{watchOnce.totalSizeFormatted}</div>
                <div className="kpi-label">Speicher danach frei</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon green">
                <Sparkles size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{watchOnce.uhdCount}</div>
                <div className="kpi-label">4K Ultra HD</div>
              </div>
            </div>
          </section>

          {watchOnce.items.length === 0 ? (
            <div className="empty-state">
              <Clock3 size={32} strokeWidth={1.5} color="var(--gold)" />
              <h3>Keine Filme vorgemerkt</h3>
              <p>
                Klicke unter <strong>Jellyfin → Filme</strong> bei einem Film einfach auf{' '}
                <strong>„Einmalig“</strong>, um ihn hier für nach dem Schauen (zum Löschen) zu merken.
              </p>
            </div>
          ) : (
            <div className="jf-results">
              {watchOnce.items.map((item) => (
                <article key={item.jellyfinId} className="jf-card">
                  <a
                    href={item.webUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="jf-poster"
                    title="In Jellyfin öffnen"
                  >
                    {item.posterUrl ? (
                      <img src={item.posterUrl} alt={item.title} loading="lazy" />
                    ) : (
                      <Film size={24} />
                    )}
                  </a>

                  <div style={{ minWidth: 0 }}>
                    <div className="jf-head">
                      <div style={{ minWidth: 0 }}>
                        <h3 className="jf-title">
                          <a
                            href={item.webUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
                          >
                            {item.title}
                            <ExternalLink size={13} color="var(--text-muted)" />
                          </a>
                        </h3>
                        <div className="jf-meta-line">
                          <span>{item.year || '—'}</span>
                          <span className="badge badge-gold">{item.sizeFormatted}</span>
                          {item.quality ? (
                            <span className={`badge ${item.quality === '4K UHD' ? 'badge-uhd' : 'badge-dark'}`}>
                              {item.quality}
                            </span>
                          ) : null}
                          {item.hdr ? <span className="badge badge-dark">{item.hdr}</span> : null}
                        </div>
                      </div>

                      <div className="jf-card-actions">
                        <button
                          type="button"
                          className="btn btn-danger btn-sm btn-icon"
                          onClick={() => handleRemoveWatchOnce(item.jellyfinId)}
                          title="Aus Liste entfernen"
                          aria-label="Entfernen"
                        >
                          <Trash2 size={14} />
                        </button>
                        <a
                          href={item.webUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-primary btn-sm btn-icon"
                          title="In Jellyfin öffnen"
                          aria-label="In Jellyfin öffnen"
                        >
                          <ExternalLink size={14} />
                        </a>
                      </div>
                    </div>

                    {item.filePath ? (
                      <div className="jf-path-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <FolderOpen size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                          <span className="jf-path" title={item.filePath}>
                            {item.filePath}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleRevealInFinder(item.jellyfinId, item.filePath)}
                            title="Im Finder anzeigen (oder SMB-Share öffnen)"
                          >
                            <FolderOpen size={12} /> Finder
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm btn-icon"
                            onClick={() => handleCopyPath(item.jellyfinId, item.filePath)}
                            title="Pfad kopieren"
                          >
                            {copiedId === item.jellyfinId ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          <section className="kpi-grid kpi-grid-3">
            <div className="kpi-card">
              <div className="kpi-icon blue">
                <Minimize2 size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{shrink.count}</div>
                <div className="kpi-label">Zum Verkleinern</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon gold">
                <HardDrive size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{shrink.totalSizeFormatted}</div>
                <div className="kpi-label">Aktuelle Größe gesamt</div>
              </div>
            </div>

            <div className="kpi-card">
              <div className="kpi-icon green">
                <Sparkles size={19} />
              </div>
              <div className="kpi-content">
                <div className="kpi-value">{shrink.uhdCount}</div>
                <div className="kpi-label">4K Ultra HD</div>
              </div>
            </div>
          </section>

          {shrink.items.length === 0 ? (
            <div className="empty-state">
              <Minimize2 size={32} strokeWidth={1.5} color="var(--blue)" />
              <h3>Keine Filme zum Verkleinern</h3>
              <p>
                Klicke unter <strong>Jellyfin → Filme</strong> bei zu großen Dateien einfach auf{' '}
                <strong>„Verkleinern“</strong>, um sie hier im Blick zu behalten.
              </p>
            </div>
          ) : (
            <div className="jf-results">
              {shrink.items.map((item) => (
                <article key={item.jellyfinId} className="jf-card">
                  <a
                    href={item.webUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="jf-poster"
                    title="In Jellyfin öffnen"
                  >
                    {item.posterUrl ? (
                      <img src={item.posterUrl} alt={item.title} loading="lazy" />
                    ) : (
                      <Film size={24} />
                    )}
                  </a>

                  <div style={{ minWidth: 0 }}>
                    <div className="jf-head">
                      <div style={{ minWidth: 0 }}>
                        <h3 className="jf-title">
                          <a
                            href={item.webUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
                          >
                            {item.title}
                            <ExternalLink size={13} color="var(--text-muted)" />
                          </a>
                        </h3>
                        <div className="jf-meta-line">
                          <span>{item.year || '—'}</span>
                          <span className="badge badge-gold">{item.sizeFormatted}</span>
                          {item.quality ? (
                            <span className={`badge ${item.quality === '4K UHD' ? 'badge-uhd' : 'badge-dark'}`}>
                              {item.quality}
                            </span>
                          ) : null}
                          {item.hdr ? <span className="badge badge-dark">{item.hdr}</span> : null}
                        </div>
                      </div>

                      <div className="jf-card-actions">
                        <button
                          type="button"
                          className="btn btn-danger btn-sm btn-icon"
                          onClick={() => handleRemoveShrink(item.jellyfinId)}
                          title="Aus Liste entfernen"
                          aria-label="Entfernen"
                        >
                          <Trash2 size={14} />
                        </button>
                        <a
                          href={item.webUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn btn-primary btn-sm btn-icon"
                          title="In Jellyfin öffnen"
                          aria-label="In Jellyfin öffnen"
                        >
                          <ExternalLink size={14} />
                        </a>
                      </div>
                    </div>

                    {item.filePath ? (
                      <div className="jf-path-row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <FolderOpen size={14} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                          <span className="jf-path" title={item.filePath}>
                            {item.filePath}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleRevealInFinder(item.jellyfinId, item.filePath)}
                            title="Im Finder anzeigen (oder SMB-Share öffnen)"
                          >
                            <FolderOpen size={12} /> Finder
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm btn-icon"
                            onClick={() => handleCopyPath(item.jellyfinId, item.filePath)}
                            title="Pfad kopieren"
                          >
                            {copiedId === item.jellyfinId ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
