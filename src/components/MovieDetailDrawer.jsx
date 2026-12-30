import React, { useState } from 'react';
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
  CheckCircle2,
  Circle,
} from 'lucide-react';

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
  onToggleWatched,
  onRefreshImdb,
  onCheckJellyfin,
}) {
  const [refreshing, setRefreshing] = useState(false);

  if (!movie) return null;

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

            {movie.imdbUrl ? (
              <div style={{ marginTop: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <a
                  href={movie.imdbUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-secondary btn-sm"
                >
                  <ExternalLink size={13} /> IMDb
                </a>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={handleRefresh}
                  disabled={refreshing}
                  type="button"
                >
                  <RefreshCw size={13} className={refreshing ? 'spin' : ''} />
                  Daten aktualisieren
                </button>
              </div>
            ) : null}
          </div>
        </div>

        <div className="drawer-actions">
          <button
            className="btn btn-primary btn-sm"
            onClick={() => onMove(movie)}
            type="button"
          >
            <ArrowRightLeft size={13} />
            {movie.listType === 'wishlist' ? 'In Sammlung übernehmen' : 'Auf Wunschliste'}
          </button>

          <button
            className="btn btn-secondary btn-sm"
            onClick={() => onCheckJellyfin(movie.title)}
            type="button"
          >
            <Server size={13} /> In Jellyfin prüfen
          </button>

          <button
            className="btn btn-secondary btn-sm"
            onClick={() => onToggleWatched(movie)}
            type="button"
          >
            {movie.watched ? (
              <>
                <CheckCircle2 size={13} color="#34d399" /> Gesehen
              </>
            ) : (
              <>
                <Circle size={13} /> Ungesehen
              </>
            )}
          </button>
        </div>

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
                {movie.listType === 'wishlist' ? 'Zielpreis / Priorität' : 'Regal / Standort'}
              </div>
              <div className="detail-item-value">
                {movie.listType === 'wishlist'
                  ? [
                      movie.targetPrice ? `${movie.targetPrice.toFixed(2)} €` : null,
                      movie.priority === 'high'
                        ? 'Hoch'
                        : movie.priority === 'low'
                          ? 'Niedrig'
                          : 'Mittel',
                    ]
                      .filter(Boolean)
                      .join(' · ')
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
