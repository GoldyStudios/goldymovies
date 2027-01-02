import React from 'react';
import { Film, Star, Sparkles, Disc3, Layers, Shield } from 'lucide-react';

const PRIORITY_MAP = {
  high: { label: 'Hoch', cls: 'badge-rose' },
  medium: { label: 'Mittel', cls: 'badge-amber' },
  low: { label: 'Niedrig', cls: 'badge-dark' },
};

function getFormatMeta(format) {
  if (format === '4K UHD') return { cls: 'badge-uhd', Icon: Sparkles, label: '4K UHD' };
  if (format === 'Boxset') return { cls: 'badge-boxset', Icon: Layers, label: 'Boxset' };
  if (format === 'Blu-ray') return { cls: 'badge-bluray', Icon: Disc3, label: 'Blu-ray' };
  return { cls: 'badge-dark', Icon: Disc3, label: format || 'Disc' };
}

export function MovieCard({ movie, onClick, onContextMenu }) {
  const isBoxset = movie.edition === 'Boxset' || movie.format === 'Boxset' || (movie.boxsetItems?.length || 0) > 0;
  const fmt = isBoxset
    ? { cls: 'badge-boxset', Icon: Layers, label: movie.boxsetItems?.length ? `Boxset · ${movie.boxsetItems.length}` : 'Boxset' }
    : getFormatMeta(movie.format);
  const FormatIcon = fmt.Icon;
  const priority = PRIORITY_MAP[movie.priority] || PRIORITY_MAP.medium;
  const isSteelbook = movie.edition === 'Steelbook';

  return (
    <button
      className="movie-card"
      onClick={() => onClick(movie)}
      onContextMenu={(e) => {
        if (!onContextMenu) return;
        e.preventDefault();
        onContextMenu(e, movie);
      }}
      type="button"
    >
      <div className="poster-frame">
        {movie.posterUrl ? (
          <img
            src={movie.posterUrl}
            alt={movie.title}
            className="poster-img"
            loading="lazy"
          />
        ) : (
          <div className="poster-fallback">
            <Film size={28} strokeWidth={1.5} />
            <span>{movie.title}</span>
          </div>
        )}

        <div className="poster-scrim" />

        <div className="poster-badges">
          {isBoxset ? (
            <span className={`badge ${fmt.cls}`}>
              <FormatIcon size={10} strokeWidth={2.3} />
              {fmt.label}
            </span>
          ) : (
            <span />
          )}
          {movie.imdbRating ? (
            <span className="badge badge-dark">
              <Star size={10} fill="#eab308" color="#eab308" />
              {Number(movie.imdbRating).toFixed(1)}
            </span>
          ) : null}
        </div>
      </div>

      <div className="card-meta">
        <div className="card-title" title={movie.title}>
          {movie.title}
        </div>
        <div className="card-sub">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {movie.year || '—'}
            {isSteelbook ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'var(--text-secondary)' }}>
                · <Shield size={10} /> Steelbook
              </span>
            ) : null}
          </span>
          {movie.listType === 'wishlist' ? (
            <span className={`badge ${priority.cls}`} style={{ fontSize: '10px', padding: '1px 6px' }}>
              {priority.label}
            </span>
          ) : null}
        </div>
        {movie.matchedBoxsetItem ? (
          <div
            className="badge badge-gold"
            style={{ marginTop: 4, fontSize: 10.5, padding: '2px 7px', width: 'fit-content', maxWidth: '100%' }}
            title={`Enthält: ${movie.matchedBoxsetItem.title}`}
          >
            <Layers size={10} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {movie.matchedBoxsetItem.title}
            </span>
          </div>
        ) : null}
      </div>
    </button>
  );
}

export function MovieRow({ movie, onClick, onContextMenu }) {
  const isBoxset = movie.edition === 'Boxset' || movie.format === 'Boxset' || (movie.boxsetItems?.length || 0) > 0;
  const fmt = isBoxset
    ? { cls: 'badge-boxset', Icon: Layers, label: movie.boxsetItems?.length ? `Boxset · ${movie.boxsetItems.length}` : 'Boxset' }
    : getFormatMeta(movie.format);
  const FormatIcon = fmt.Icon;

  return (
    <button
      className="movie-row"
      onClick={() => onClick(movie)}
      onContextMenu={(e) => {
        if (!onContextMenu) return;
        e.preventDefault();
        onContextMenu(e, movie);
      }}
      type="button"
    >
      <div className="row-thumb">
        {movie.posterUrl ? (
          <img src={movie.posterUrl} alt={movie.title} loading="lazy" />
        ) : (
          <Film size={16} />
        )}
      </div>

      <div style={{ minWidth: 0 }}>
        <div className="row-title">{movie.title}</div>
        <div className="row-sub">
          {[movie.director, movie.genre].filter(Boolean).join(' · ') || movie.notes || '—'}
        </div>
      </div>

      <div className="hide-mobile" style={{ fontSize: '13px', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
        {movie.year || '—'}
      </div>

      <div className="hide-mobile">
        {isBoxset ? (
          <span className={`badge ${fmt.cls}`}>
            <FormatIcon size={10} strokeWidth={2.3} />
            {fmt.label}
          </span>
        ) : (
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>—</span>
        )}
      </div>

      <div className="hide-mobile" style={{ fontSize: '13px', color: 'var(--gold)', fontVariantNumeric: 'tabular-nums' }}>
        {movie.imdbRating ? (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Star size={12} fill="#eab308" color="#eab308" />
            {Number(movie.imdbRating).toFixed(1)}
          </span>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>—</span>
        )}
      </div>

      <div style={{ fontSize: '12px', color: 'var(--text-muted)', textAlign: 'right' }}>
        {movie.listType === 'wishlist'
          ? PRIORITY_MAP[movie.priority]?.label || 'Mittel'
          : movie.edition && movie.edition !== 'Standard'
            ? movie.edition
            : movie.shelfLocation || '—'}
      </div>
    </button>
  );
}
