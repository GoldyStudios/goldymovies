import React, { useEffect, useState } from 'react';
import { X, Search, Film, Loader2, Check } from 'lucide-react';
import { api } from '../api.js';

const EMPTY_FORM = {
  title: '',
  year: '',
  imdbId: '',
  imdbRating: '',
  imdbVotes: '',
  runtimeMinutes: '',
  genre: '',
  director: '',
  actors: '',
  plot: '',
  posterUrl: '',
  listType: 'collection',
  format: '4K UHD',
  edition: 'Standard',
  audioFormat: '',
  shelfLocation: '',
  priority: 'medium',
  targetPrice: '',
  watched: false,
  notes: '',
};

export function MovieFormModal({ initialMovie, defaultListType = 'collection', onClose, onSave }) {
  const isEditing = Boolean(initialMovie?.id);

  const [form, setForm] = useState(() =>
    initialMovie
      ? {
          ...EMPTY_FORM,
          ...initialMovie,
          year: initialMovie.year ?? '',
          imdbRating: initialMovie.imdbRating ?? '',
          runtimeMinutes: initialMovie.runtimeMinutes ?? '',
          targetPrice: initialMovie.targetPrice ?? '',
          watched: Boolean(initialMovie.watched),
        }
      : { ...EMPTY_FORM, listType: defaultListType }
  );

  const [imdbQuery, setImdbQuery] = useState('');
  const [imdbResults, setImdbResults] = useState([]);
  const [imdbSource, setImdbSource] = useState('');
  const [searching, setSearching] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isEditing || imdbQuery.trim().length < 2) {
      setImdbResults([]);
      return undefined;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.searchImdb(imdbQuery.trim());
        setImdbResults(res.results || []);
        setImdbSource(res.source || '');
      } catch {
        setImdbResults([]);
      } finally {
        setSearching(false);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [imdbQuery, isEditing]);

  const handleSelectImdb = async (item) => {
    setForm((prev) => ({
      ...prev,
      title: item.title || prev.title,
      year: item.year ?? prev.year,
      imdbId: item.imdbId || prev.imdbId,
      posterUrl: item.poster || prev.posterUrl,
      actors: item.actors || prev.actors,
    }));
    setImdbResults([]);
    setImdbQuery('');

    setLoadingDetail(true);
    try {
      const lookup = item.lookupId || (item.tmdbId ? `tmdb:${item.tmdbId}` : item.imdbId);
      const detail = await api.getImdbTitle(lookup);
      setForm((prev) => ({
        ...prev,
        title: detail.title || prev.title,
        year: detail.year ?? prev.year,
        imdbId: detail.imdbId || prev.imdbId,
        imdbRating: detail.rating ?? prev.imdbRating,
        imdbVotes: detail.votes ?? prev.imdbVotes,
        runtimeMinutes: detail.runtimeMinutes ?? prev.runtimeMinutes,
        genre: detail.genre || prev.genre,
        director: detail.director || prev.director,
        actors: detail.actors || prev.actors,
        plot: detail.plot || prev.plot,
        posterUrl: detail.poster || prev.posterUrl,
      }));
    } catch {
      // Keep basic search suggestion data
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError('Bitte einen Filmtitel angeben.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await onSave({
        ...form,
        title: form.title.trim(),
        year: form.year === '' ? null : Number(form.year),
        imdbRating: form.imdbRating === '' ? null : Number(form.imdbRating),
        runtimeMinutes: form.runtimeMinutes === '' ? null : Number(form.runtimeMinutes),
        targetPrice: form.targetPrice === '' ? null : Number(form.targetPrice),
      });
    } catch (err) {
      setError(err.message || 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {isEditing ? 'Film bearbeiten' : 'Film hinzufügen'}
          </h2>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Schließen" type="button">
            <X size={18} />
          </button>
        </div>

        {!isEditing ? (
          <div className="imdb-search-wrap">
            <label className="label" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span>Aus TMDb / IMDb suchen & automatisch ausfüllen</span>
              {loadingDetail ? (
                <span style={{ color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Loader2 size={12} className="spin" /> Lade Details…
                </span>
              ) : imdbSource ? (
                <span style={{ color: 'var(--text-muted)' }}>
                  Quelle: {imdbSource === 'tmdb' ? 'TMDb + IMDb' : imdbSource === 'omdb' ? 'OMDb / IMDb' : 'IMDb'}
                </span>
              ) : null}
            </label>
            <div className="search-box" style={{ maxWidth: 'none' }}>
              <Search size={15} />
              <input
                className="input search-input"
                placeholder="z. B. Dune, Inception, Blade Runner…"
                value={imdbQuery}
                onChange={(e) => setImdbQuery(e.target.value)}
                autoFocus
              />
            </div>

            {searching ? (
              <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Loader2 size={13} className="spin" /> Suche in IMDb…
              </div>
            ) : imdbResults.length > 0 ? (
              <div className="imdb-results">
                {imdbResults.map((item) => (
                  <button
                    key={item.lookupId || item.imdbId || item.tmdbId}
                    type="button"
                    className="imdb-item"
                    onClick={() => handleSelectImdb(item)}
                  >
                    <div className="imdb-thumb">
                      {item.poster ? (
                        <img src={item.poster} alt={item.title} />
                      ) : (
                        <Film size={14} />
                      )}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                        {item.title}{' '}
                        {item.year ? (
                          <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
                            ({item.year})
                          </span>
                        ) : null}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.actors || item.imdbId}
                      </div>
                    </div>
                    <span className="badge badge-gold" style={{ fontSize: 10.5 }}>Übernehmen</span>
                  </button>
                ))}
              </div>
            ) : form.imdbId ? (
              <div style={{ marginTop: 8, fontSize: 12, color: 'var(--green)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <Check size={13} /> Verknüpft mit IMDb ({form.imdbId})
              </div>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <div className="hint-box" style={{ borderColor: 'rgba(251,113,133,0.4)', color: 'var(--rose)', marginBottom: 14 }}>
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="field full">
              <label className="label">Titel *</label>
              <input
                className="input"
                value={form.title}
                onChange={(e) => handleChange('title', e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label className="label">Liste</label>
              <select
                className="select"
                value={form.listType}
                onChange={(e) => handleChange('listType', e.target.value)}
              >
                <option value="collection">Sammlung (im Besitz)</option>
                <option value="wishlist">Wunschliste</option>
              </select>
            </div>

            <div className="field">
              <label className="label">Disc-Format</label>
              <select
                className="select"
                value={form.format}
                onChange={(e) => handleChange('format', e.target.value)}
              >
                <option value="4K UHD">4K UHD</option>
                <option value="Blu-ray">Blu-ray</option>
                <option value="DVD">DVD</option>
                <option value="Boxset">Boxset</option>
              </select>
            </div>

            <div className="field">
              <label className="label">Edition</label>
              <select
                className="select"
                value={form.edition || 'Standard'}
                onChange={(e) => handleChange('edition', e.target.value)}
              >
                <option value="Standard">Standard</option>
                <option value="Steelbook">Steelbook</option>
                <option value="Mediabook">Mediabook</option>
                <option value="Collector">Collector</option>
                <option value="Boxset">Boxset</option>
              </select>
            </div>

            <div className="field">
              <label className="label">Erscheinungsjahr</label>
              <input
                className="input"
                type="number"
                value={form.year}
                onChange={(e) => handleChange('year', e.target.value)}
                placeholder="2024"
              />
            </div>

            <div className="field">
              <label className="label">IMDb-ID</label>
              <input
                className="input"
                value={form.imdbId || ''}
                onChange={(e) => handleChange('imdbId', e.target.value)}
                placeholder="tt15239678"
              />
            </div>

            <div className="field">
              <label className="label">IMDb-Bewertung</label>
              <input
                className="input"
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={form.imdbRating}
                onChange={(e) => handleChange('imdbRating', e.target.value)}
                placeholder="8.5"
              />
            </div>

            <div className="field">
              <label className="label">Tonformat</label>
              <input
                className="input"
                value={form.audioFormat || ''}
                onChange={(e) => handleChange('audioFormat', e.target.value)}
                placeholder="Dolby Atmos"
              />
            </div>

            {form.listType === 'collection' ? (
              <div className="field">
                <label className="label">Regal / Standort</label>
                <input
                  className="input"
                  value={form.shelfLocation || ''}
                  onChange={(e) => handleChange('shelfLocation', e.target.value)}
                  placeholder="Regal A · Fach 1"
                />
              </div>
            ) : (
              <>
                <div className="field">
                  <label className="label">Priorität</label>
                  <select
                    className="select"
                    value={form.priority}
                    onChange={(e) => handleChange('priority', e.target.value)}
                  >
                    <option value="high">Hoch</option>
                    <option value="medium">Mittel</option>
                    <option value="low">Niedrig</option>
                  </select>
                </div>
                <div className="field">
                  <label className="label">Zielpreis (€)</label>
                  <input
                    className="input"
                    type="number"
                    step="0.01"
                    value={form.targetPrice}
                    onChange={(e) => handleChange('targetPrice', e.target.value)}
                    placeholder="24.99"
                  />
                </div>
              </>
            )}

            <div className="field full">
              <label className="label">Notizen</label>
              <textarea
                className="textarea"
                value={form.notes || ''}
                onChange={(e) => handleChange('notes', e.target.value)}
                placeholder="Edition-Details, Bildqualität, Bemerkungen…"
              />
            </div>

            <div className="field full">
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.watched}
                  onChange={(e) => handleChange('watched', e.target.checked)}
                />
                Bereits gesehen
              </label>
            </div>
          </div>

          <div className="form-footer">
            <button className="btn btn-secondary" type="button" onClick={onClose}>
              Abbrechen
            </button>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? 'Speichert…' : isEditing ? 'Speichern' : 'Hinzufügen'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
