import React, { useEffect, useState } from 'react';
import {
  X,
  Star,
  ExternalLink,
  RefreshCw,
  Pencil,
  Trash2,
  ArrowRightLeft,
  Server,
  Film,
  Layers,
  Plus,
  Search,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '../api.js';

function formatRuntime(minutes) {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h} Std. ${m} Min.` : `${m} Min.`;
}

export function MovieDetailDrawer({
  movie,
  onClose,
  onEdit,
  onDelete,
  onMove,
  onRefreshImdb,
  onCheckJellyfin,
  onMovieUpdated,
}) {
  const [refreshing, setRefreshing] = useState(false);
  const [showAddBoxItem, setShowAddBoxItem] = useState(false);
  const [boxQuery, setBoxQuery] = useState('');
  const [boxResults, setBoxResults] = useState([]);
  const [boxSearching, setBoxSearching] = useState(false);
  const [showCoverPicker, setShowCoverPicker] = useState(false);
  const [coverPosters, setCoverPosters] = useState([]);
  const [coverLoading, setCoverLoading] = useState(false);
  const [coverFilterId, setCoverFilterId] = useState('all');
  const [customCoverUrl, setCustomCoverUrl] = useState('');

  useEffect(() => {
    if (!showAddBoxItem || boxQuery.trim().length < 2) {
      setBoxResults([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      setBoxSearching(true);
      try {
        const res = await api.searchImdb(boxQuery.trim());
        setBoxResults(res.results || []);
      } catch {
        setBoxResults([]);
      } finally {
        setBoxSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [showAddBoxItem, boxQuery]);

  if (!movie) return null;

  const isBoxset =
    movie.edition === 'Boxset' || movie.format === 'Boxset' || (movie.boxsetItems?.length || 0) > 0;

  const handleAddBoxItem = async (item) => {
    try {
      let detail = item;
      if (item.lookupId || item.tmdbId) {
        try {
          detail = await api.getImdbTitle(item.lookupId || `tmdb:${item.tmdbId}`);
        } catch {
          // keep search hit
        }
      }
      const updated = await api.addBoxsetItem(movie.id, {
        title: detail.title || item.title,
        year: detail.year ?? item.year,
        imdbId: detail.imdbId || item.imdbId || null,
        posterUrl: detail.poster || item.poster || null,
      });
      onMovieUpdated?.(updated);
      setBoxQuery('');
      setBoxResults([]);
      setShowAddBoxItem(false);
    } catch {
      // handled silently
    }
  };

  const handleRemoveBoxItem = async (itemId) => {
    const updated = await api.removeBoxsetItem(movie.id, itemId);
    onMovieUpdated?.(updated);
  };

  const handleOpenCoverPicker = async (specificImdbId = null) => {
    if (specificImdbId === null) {
      const next = !showCoverPicker;
      setShowCoverPicker(next);
      if (!next) return;
      setCoverFilterId('all');
    }

    setCoverLoading(true);
    try {
      const boxItemsWithImdb = (movie.boxsetItems || []).filter((it) => it.imdbId);
      if (specificImdbId && specificImdbId !== 'all') {
        const res = await api.getImdbPosters({ imdbId: specificImdbId });
        setCoverPosters(res.posters || []);
      } else if (boxItemsWithImdb.length > 0) {
        const imdbIds = boxItemsWithImdb.map((it) => it.imdbId);
        const res = await api.getImdbPosters({ imdbIds });
        const ownPosters = (movie.boxsetItems || [])
          .filter((it) => it.posterUrl)
          .map((it) => ({ url: it.posterUrl, lang: 'box', imdbId: it.imdbId, title: it.title }));
        const seen = new Set();
        const merged = [];
        for (const p of [...ownPosters, ...(res.posters || [])]) {
          if (!p?.url || seen.has(p.url)) continue;
          seen.add(p.url);
          merged.push(p);
        }
        setCoverPosters(merged);
      } else {
        const res = await api.getImdbPosters({
          imdbId: movie.imdbId || '',
          q: movie.title || '',
        });
        setCoverPosters(res.posters || []);
      }
    } catch {
      setCoverPosters([]);
    } finally {
      setCoverLoading(false);
    }
  };

  const handleSelectCover = async (url) => {
    if (!url || !url.trim()) return;
    const updated = await api.updateMovie(movie.id, { posterUrl: url.trim() });
    onMovieUpdated?.(updated);
    setShowCoverPicker(false);
    setCustomCoverUrl('');
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshImdb(movie.id);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="overlay drawer-overlay" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header" style={{ marginBottom: 0 }}>
          <span className={`badge ${movie.listType === 'collection' ? 'badge-green' : 'badge-amber'}`}>
            {movie.listType === 'collection' ? 'In Sammlung' : 'Wunschliste'}
          </span>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Schließen" type="button">
            <X size={18} />
          </button>
        </div>

        <div className="drawer-hero">
          <div className="drawer-poster">
            {movie.posterUrl ? (
              <img src={movie.posterUrl} alt={movie.title} />
            ) : (
              <Film size={28} />
            )}
          </div>

          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: '21px', fontWeight: 600, letterSpacing: '-0.02em' }}>
              {movie.title}
            </h2>
            <p style={{ margin: '6px 0 10px', fontSize: '13.5px', color: 'var(--text-secondary)' }}>
              {[movie.year, formatRuntime(movie.runtimeMinutes)].filter(Boolean).join(' · ') || '—'}
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              <span className={`badge ${movie.format === '4K UHD' ? 'badge-uhd' : 'badge-dark'}`}>
                {movie.format}
              </span>
              {movie.edition && movie.edition !== 'Standard' ? (
                <span className="badge badge-dark">{movie.edition}</span>
              ) : null}
              {movie.imdbRating ? (
                <span className="badge badge-gold">
                  <Star size={11} fill="#e5b84b" color="#e5b84b" />
                  {Number(movie.imdbRating).toFixed(1)} IMDb
                </span>
              ) : null}
            </div>

            <div style={{ marginTop: '12px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                className="btn btn-secondary btn-sm btn-icon"
                onClick={() => handleOpenCoverPicker(null)}
                title="Cover / Bild ändern"
                type="button"
              >
                <ImageIcon size={14} />
              </button>
              {movie.imdbUrl ? (
                <>
                  <a
                    href={movie.imdbUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-secondary btn-sm"
                    title="Auf IMDb öffnen"
                  >
                    IMDb <ExternalLink size={12} />
                  </a>
                  <button
                    className="btn btn-secondary btn-sm btn-icon"
                    onClick={handleRefresh}
                    disabled={refreshing}
                    title="TMDb/IMDb-Daten aktualisieren"
                    type="button"
                  >
                    <RefreshCw size={13} className={refreshing ? 'spin' : ''} />
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </div>

        {showCoverPicker ? (
          <div className="detail-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div className="detail-item-label" style={{ marginBottom: 0 }}>
                Cover auswählen
              </div>
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: 4 }}
                onClick={() => setShowCoverPicker(false)}
              >
                <X size={14} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
              <input
                className="input"
                placeholder="Eigene Bild-URL einfügen…"
                value={customCoverUrl}
                onChange={(e) => setCustomCoverUrl(e.target.value)}
                style={{ fontSize: 12.5, padding: '7px 10px' }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => handleSelectCover(customCoverUrl)}
                disabled={!customCoverUrl.trim()}
              >
                OK
              </button>
            </div>

            {(movie.boxsetItems || []).filter((it) => it.imdbId).length > 1 ? (
              <div
                className="filter-pills jf-subtabs"
                style={{ marginBottom: 10, maxWidth: '100%' }}
              >
                <button
                  type="button"
                  className={`pill ${coverFilterId === 'all' ? 'active' : ''}`}
                  onClick={() => {
                    setCoverFilterId('all');
                    handleOpenCoverPicker('all');
                  }}
                >
                  Alle Filme
                </button>
                {(movie.boxsetItems || [])
                  .filter((it) => it.imdbId)
                  .map((it) => (
                    <button
                      key={it.id}
                      type="button"
                      className={`pill ${coverFilterId === it.imdbId ? 'active' : ''}`}
                      onClick={() => {
                        setCoverFilterId(it.imdbId);
                        handleOpenCoverPicker(it.imdbId);
                      }}
                    >
                      {it.title}
                    </button>
                  ))}
              </div>
            ) : null}

            {coverLoading ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Loader2 size={13} className="spin" /> Lade Cover…
              </div>
            ) : coverPosters.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Keine alternativen TMDb-Cover gefunden — füge oben eine Bild-URL ein.
              </div>
            ) : (
              <div className="poster-picker-grid">
                {coverPosters.map((p) => (
                  <button
                    key={p.url}
                    type="button"
                    className={`poster-picker-item ${movie.posterUrl === p.url ? 'active' : ''}`}
                    onClick={() => handleSelectCover(p.url)}
                    title={p.title ? `${p.title} (${(p.lang || '').toUpperCase()})` : `Cover wählen (${(p.lang || '').toUpperCase()})`}
                  >
                    <img src={p.url} alt={p.title || 'Cover Option'} loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        <div className="drawer-actions">
          <button
            className="btn btn-primary btn-sm"
            onClick={() => onMove(movie)}
            type="button"
            title={movie.listType === 'wishlist' ? 'In Sammlung übernehmen' : 'Auf Wunschliste verschieben'}
          >
            <ArrowRightLeft size={13} />
            {movie.listType === 'wishlist' ? 'Sammlung' : 'Wunschliste'}
          </button>

          <button
            className="btn btn-secondary btn-sm btn-icon"
            onClick={() => onCheckJellyfin(movie.title)}
            type="button"
            title="In Jellyfin suchen"
          >
            <Server size={14} />
          </button>
        </div>

        {isBoxset ? (
          <div className="detail-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div className="detail-item-label" style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 0 }}>
                <Layers size={12} color="var(--violet)" />
                Enthaltene Filme ({movie.boxsetItems?.length || 0})
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowAddBoxItem((v) => !v)}
              >
                <Plus size={12} /> Film zur Box
              </button>
            </div>

            {showAddBoxItem ? (
              <div className="imdb-search-wrap" style={{ marginBottom: 12, padding: 10 }}>
                <div className="search-box" style={{ maxWidth: 'none' }}>
                  <Search size={14} />
                  <input
                    className="input search-input"
                    placeholder="Film in TMDb/IMDb suchen…"
                    value={boxQuery}
                    onChange={(e) => setBoxQuery(e.target.value)}
                    autoFocus
                  />
                </div>
                {boxSearching ? (
                  <div style={{ marginTop: 8, fontSize: 12, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Loader2 size={12} className="spin" /> Suche…
                  </div>
                ) : boxResults.length > 0 ? (
                  <div className="imdb-results" style={{ maxHeight: 180 }}>
                    {boxResults.map((res) => (
                      <button
                        key={res.lookupId || res.imdbId || res.tmdbId}
                        type="button"
                        className="imdb-item"
                        onClick={() => handleAddBoxItem(res)}
                      >
                        <div className="imdb-thumb">
                          {res.poster ? <img src={res.poster} alt={res.title} /> : <Film size={12} />}
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 600 }}>{res.title}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{res.year || '—'}</div>
                        </div>
                        <span className="badge badge-gold" style={{ fontSize: 10 }}>+ Rein</span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {(movie.boxsetItems || []).map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '7px 9px',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                  }}
                >
                  <div className="imdb-thumb" style={{ width: 28, height: 42 }}>
                    {item.posterUrl ? <img src={item.posterUrl} alt={item.title} /> : <Film size={12} />}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.title}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{item.year || '—'}</div>
                  </div>
                  {item.imdbUrl ? (
                    <a href={item.imdbUrl} target="_blank" rel="noreferrer" className="btn btn-ghost" style={{ padding: 5 }} title="IMDb">
                      <ExternalLink size={12} />
                    </a>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: 5 }}
                    title="Aus Box entfernen"
                    onClick={() => handleRemoveBoxItem(item.id)}
                  >
                    <X size={13} />
                  </button>
                </div>
              ))}
              {(!movie.boxsetItems || movie.boxsetItems.length === 0) ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Noch keine Einzelfilme in dieser Box hinterlegt.
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {movie.plot ? (
          <div className="detail-section">
            <div className="detail-item-label">Handlung</div>
            <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {movie.plot}
            </p>
          </div>
        ) : null}

        <div className="detail-section">
          <div className="detail-grid">
            <div>
              <div className="detail-item-label">Regie</div>
              <div className="detail-item-value">{movie.director || '—'}</div>
            </div>
            <div>
              <div className="detail-item-label">Genre</div>
              <div className="detail-item-value">{movie.genre || '—'}</div>
            </div>
            <div>
              <div className="detail-item-label">Tonformat</div>
              <div className="detail-item-value">{movie.audioFormat || '—'}</div>
            </div>
            <div>
              <div className="detail-item-label">
                {movie.listType === 'wishlist' ? 'Priorität' : 'Regal / Standort'}
              </div>
              <div className="detail-item-value">
                {movie.listType === 'wishlist'
                  ? movie.priority === 'high'
                    ? 'Hoch'
                    : movie.priority === 'low'
                      ? 'Niedrig'
                      : 'Mittel'
                  : movie.shelfLocation || '—'}
              </div>
            </div>
            {movie.actors ? (
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="detail-item-label">Besetzung</div>
                <div className="detail-item-value">{movie.actors}</div>
              </div>
            ) : null}
            {movie.notes ? (
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="detail-item-label">Notizen</div>
                <div className="detail-item-value" style={{ color: 'var(--text-secondary)' }}>
                  {movie.notes}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div
          style={{
            marginTop: 'auto',
            paddingTop: '16px',
            borderTop: '1px solid var(--border)',
            display: 'flex',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => onEdit(movie)}
            type="button"
          >
            <Pencil size={13} /> Bearbeiten
          </button>
          <button
            className="btn btn-danger btn-sm"
            onClick={() => onDelete(movie)}
            type="button"
          >
            <Trash2 size={13} /> Löschen
          </button>
        </div>
      </aside>
    </div>
  );
}
