import React, { useEffect, useState } from 'react';
import {
  X,
  Search,
  Film,
  Layers,
  Loader2,
  Star,
  Plus,
  ChevronDown,
  ChevronUp,
  Check,
} from 'lucide-react';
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

  const [entryType, setEntryType] = useState(() =>
    initialMovie?.edition === 'Boxset' || initialMovie?.format === 'Boxset' ? 'boxset' : 'single'
  );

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
      : { ...EMPTY_FORM, listType: defaultListType, format: '4K UHD' }
  );

  // Selected child movies when creating a brand-new Boxset
  const [boxItems, setBoxItems] = useState([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dupMatches, setDupMatches] = useState([]);

  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults([]);
      return undefined;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.searchImdb(searchQuery.trim());
        setSearchResults(res.results || []);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 280);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchDetailBestEffort = async (item) => {
    const lookup = item.lookupId || (item.tmdbId ? `tmdb:${item.tmdbId}` : item.imdbId);
    if (!lookup) return item;
    try {
      return await api.getImdbTitle(lookup);
    } catch {
      return item;
    }
  };

  const handleSelectSingle = async (item) => {
    setForm((prev) => ({
      ...prev,
      title: item.title || prev.title,
      year: item.year ?? prev.year,
      imdbId: item.imdbId || prev.imdbId,
      posterUrl: item.poster || prev.posterUrl,
      actors: item.actors || prev.actors,
    }));
    setSearchResults([]);
    setSearchQuery('');

    setLoadingDetail(true);
    const detail = await fetchDetailBestEffort(item);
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
    setLoadingDetail(false);

    // Prüfen, ob der Film bereits in Sammlung oder Boxset liegt
    try {
      const dup = await api.checkDuplicate({
        imdbId: detail.imdbId || item.imdbId || '',
        title: detail.title || item.title || '',
        year: detail.year ?? item.year ?? '',
      });
      setDupMatches(dup.matches || []);
    } catch {
      setDupMatches([]);
    }
  };

  const handleAddToBox = async (item) => {
    const tempId = item.lookupId || item.imdbId || `${item.title}-${item.year}`;
    const normTitle = String(item.title || '').trim().toLowerCase();
    // Wenn bereits ausgewählt (per Key, IMDb-ID oder Titel+Jahr): Klick entfernt ihn sauber
    const exists = boxItems.some(
      (b) =>
        b._key === tempId ||
        (item.imdbId && b.imdbId === item.imdbId) ||
        (String(b.title || '').trim().toLowerCase() === normTitle && (b.year || null) === (item.year || null))
    );
    if (exists) {
      setBoxItems((prev) =>
        prev.filter(
          (b) =>
            !(
              b._key === tempId ||
              (item.imdbId && b.imdbId === item.imdbId) ||
              (String(b.title || '').trim().toLowerCase() === normTitle && (b.year || null) === (item.year || null))
            )
        )
      );
      return;
    }

    const base = {
      _key: tempId,
      title: item.title,
      year: item.year ?? null,
      imdbId: item.imdbId || null,
      posterUrl: item.poster || null,
    };

    setBoxItems((prev) => [...prev, base]);

    // Automatisch erstes Poster für die Box übernehmen, falls noch keins gesetzt
    if (!form.posterUrl && item.poster) {
      setForm((prev) => ({ ...prev, posterUrl: prev.posterUrl || item.poster }));
    }

    // Suchbegriff & Ergebnisliste bewusst stehen lassen, damit Teil 1, 2, 3 … direkt nacheinander anklickbar sind!

    const detail = await fetchDetailBestEffort(item);
    setBoxItems((prev) =>
      prev.map((b) =>
        b._key === tempId
          ? {
              ...b,
              title: detail.title || b.title,
              year: detail.year ?? b.year,
              imdbId: detail.imdbId || b.imdbId,
              posterUrl: detail.poster || b.posterUrl,
            }
          : b
      )
    );
  };

  const handleRemoveBoxItem = (key) => {
    setBoxItems((prev) => prev.filter((b) => b._key !== key));
  };

  const handleChange = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError(
        entryType === 'boxset'
          ? 'Bitte gib der Filmbox einen Namen (z. B. „Zurück in die Zukunft Trilogie“).'
          : 'Bitte wähle einen Film aus oder gib einen Titel ein.'
      );
      return;
    }

    setSaving(true);
    setError('');
    try {
      const targetList = form.listType === 'wishlist' ? 'wishlist' : 'collection';
      await onSave({
        ...form,
        listType: targetList,
        title: form.title.trim(),
        format: '4K UHD',
        edition: entryType === 'boxset' ? 'Boxset' : form.edition === 'Boxset' ? 'Standard' : form.edition,
        year: form.year === '' ? null : Number(form.year),
        imdbRating: form.imdbRating === '' ? null : Number(form.imdbRating),
        runtimeMinutes: form.runtimeMinutes === '' ? null : Number(form.runtimeMinutes),
        targetPrice: form.targetPrice === '' ? null : Number(form.targetPrice),
        boxsetItems: entryType === 'boxset' && !isEditing ? boxItems : undefined,
      });
    } catch (err) {
      setError(err.message || 'Speichern fehlgeschlagen.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 560 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">
            {isEditing
              ? 'Bearbeiten'
              : entryType === 'boxset'
                ? 'Filmbox hinzufügen'
                : 'Film hinzufügen'}
          </h2>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Schließen" type="button">
            <X size={18} />
          </button>
        </div>

        {/* Schnelle, klare 2-Klick-Auswahl */}
        {!isEditing ? (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
            <div className="filter-pills">
              <button
                type="button"
                className={`pill ${entryType === 'single' ? 'active' : ''}`}
                onClick={() => setEntryType('single')}
              >
                <Film size={13} /> Einzelfilm
              </button>
              <button
                type="button"
                className={`pill ${entryType === 'boxset' ? 'active' : ''}`}
                onClick={() => setEntryType('boxset')}
              >
                <Layers size={13} /> Filmbox
              </button>
            </div>

            <div className="filter-pills">
              <button
                type="button"
                className={`pill ${form.listType === 'collection' ? 'active' : ''}`}
                onClick={() => handleChange('listType', 'collection')}
              >
                Sammlung
              </button>
              <button
                type="button"
                className={`pill ${form.listType === 'wishlist' ? 'active' : ''}`}
                onClick={() => handleChange('listType', 'wishlist')}
              >
                Wunschliste
              </button>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="hint-box" style={{ borderColor: 'rgba(251,113,133,0.4)', color: 'var(--rose)', marginBottom: 14 }}>
            {error}
          </div>
        ) : null}

        <form onSubmit={handleSubmit}>
          {/* BOXSET NAME zuerst */}
          {entryType === 'boxset' ? (
            <div className="field" style={{ marginBottom: 14 }}>
              <label className="label">Name der Filmbox *</label>
              <input
                className="input"
                placeholder="z. B. Indiana Jones 1–4 oder Matrix Trilogie"
                value={form.title}
                onChange={(e) => handleChange('title', e.target.value)}
                autoFocus={!isEditing}
              />
            </div>
          ) : null}

          {/* TMDb / IMDb Suche */}
          {!isEditing ? (
            <div className="imdb-search-wrap" style={{ marginBottom: 14 }}>
              <label className="label" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                <span>
                  {entryType === 'boxset'
                    ? 'Filme für die Box suchen & anklicken'
                    : 'Film in TMDb / IMDb suchen'}
                </span>
                {loadingDetail ? (
                  <span style={{ color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Loader2 size={12} className="spin" /> Lädt…
                  </span>
                ) : null}
              </label>

              <div className="search-box" style={{ maxWidth: 'none' }}>
                <Search size={15} />
                <input
                  className={`input search-input ${searchQuery ? 'has-clear' : ''}`}
                  placeholder={
                    entryType === 'boxset'
                      ? 'z. B. Matrix, Reloaded, Revolutions…'
                      : 'z. B. Oppenheimer, Dune, Heat…'
                  }
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  autoFocus={entryType === 'single'}
                />
                {searchQuery ? (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchResults([]);
                    }}
                    aria-label="Suche leeren"
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </div>

              {searching ? (
                <div style={{ marginTop: 10, fontSize: 12.5, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Loader2 size={13} className="spin" /> Suche…
                </div>
              ) : searchResults.length > 0 ? (
                <div className="imdb-results">
                  {searchResults.map((item) => {
                    const key = item.lookupId || item.imdbId || `${item.title}-${item.year}`;
                    const isAdded =
                      entryType === 'boxset' &&
                      boxItems.some((b) => b._key === key || (item.imdbId && b.imdbId === item.imdbId));

                    return (
                      <button
                        key={key}
                        type="button"
                        className="imdb-item"
                        style={isAdded ? { borderColor: 'rgba(52,211,153,0.45)', background: 'rgba(52,211,153,0.06)' } : undefined}
                        onClick={() =>
                          entryType === 'boxset' ? handleAddToBox(item) : handleSelectSingle(item)
                        }
                      >
                        <div className="imdb-thumb">
                          {item.poster ? <img src={item.poster} alt={item.title} /> : <Film size={14} />}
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
                            {item.actors || '—'}
                          </div>
                        </div>
                        <span
                          className={`badge ${isAdded ? 'badge-green' : 'badge-gold'}`}
                          style={{ fontSize: 10.5 }}
                          title={isAdded ? 'Klicken zum Entfernen' : undefined}
                        >
                          {entryType === 'boxset' ? (
                            isAdded ? (
                              <>
                                <Check size={10} /> <X size={10} />
                              </>
                            ) : (
                              <>
                                <Plus size={10} /> Rein
                              </>
                            )
                          ) : (
                            'Auswählen'
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Kompakte Vorschau für ausgewählten Einzelfilm */}
          {entryType === 'single' && form.title && !isEditing ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 14,
                padding: 12,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border-strong)',
                borderRadius: 12,
                marginBottom: 14,
              }}
            >
              <div className="imdb-thumb" style={{ width: 46, height: 68, borderRadius: 7 }}>
                {form.posterUrl ? <img src={form.posterUrl} alt={form.title} /> : <Film size={18} />}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{form.title}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 8, marginTop: 3 }}>
                  <span>{form.year || '—'}</span>
                  {form.imdbRating ? (
                    <span style={{ color: 'var(--gold)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Star size={11} fill="#eab308" color="#eab308" />
                      {Number(form.imdbRating).toFixed(1)}
                    </span>
                  ) : null}
                  <span className="badge badge-uhd" style={{ fontSize: 10 }}>4K UHD</span>
                </div>
                {form.director ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                    Regie: {form.director}
                  </div>
                ) : null}
              </div>
              <Check size={18} color="#34d399" />
            </div>
          ) : null}

          {entryType === 'single' && !isEditing && dupMatches.length > 0 ? (
            <div
              className="hint-box"
              style={{
                borderColor: 'rgba(251, 191, 36, 0.42)',
                color: 'var(--amber)',
                background: 'var(--amber-soft)',
                marginBottom: 14,
              }}
            >
              <strong>Bereits vorhanden:</strong>{' '}
              {dupMatches
                .map((m) =>
                  m.inBoxset
                    ? `in Boxset „${m.title}“`
                    : m.listType === 'collection'
                      ? `in deiner Sammlung`
                      : `auf deiner Wunschliste`
                )
                .join(' · ')}
            </div>
          ) : null}

          {/* Enthaltene Filme Liste für neue Filmbox */}
          {entryType === 'boxset' && !isEditing ? (
            <div style={{ marginBottom: 14 }}>
              <div className="label" style={{ marginBottom: 6 }}>
                Filme in dieser Box ({boxItems.length})
              </div>
              {boxItems.length === 0 ? (
                <div className="hint-box" style={{ fontSize: 12 }}>
                  Suche oben nach jedem Teil und klicke auf <strong>+ Rein</strong>.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 190, overflowY: 'auto' }}>
                  {boxItems.map((b) => (
                    <div
                      key={b._key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '6px 9px',
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid var(--border)',
                        borderRadius: 9,
                      }}
                    >
                      <div className="imdb-thumb" style={{ width: 28, height: 42 }}>
                        {b.posterUrl ? <img src={b.posterUrl} alt={b.title} /> : <Film size={12} />}
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {b.title}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          {b.year || '—'} {b.imdbId ? `· ${b.imdbId}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        style={{ padding: 5 }}
                        onClick={() => handleRemoveBoxItem(b._key)}
                        aria-label="Entfernen"
                      >
                        <X size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {/* Optionale Details eingeklappt (Weniger ist mehr!) */}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ paddingLeft: 0, color: 'var(--text-secondary)' }}
            onClick={() => setShowAdvanced((v) => !v)}
          >
            {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {showAdvanced ? 'Weniger Optionen' : 'Weitere Optionen (Edition, Notiz…)'}
          </button>

          {showAdvanced ? (
            <div className="form-grid" style={{ marginTop: 12 }}>
              {entryType === 'single' ? (
                <div className="field full">
                  <label className="label">Titel</label>
                  <input
                    className="input"
                    value={form.title}
                    onChange={(e) => handleChange('title', e.target.value)}
                  />
                </div>
              ) : null}

              {isEditing ? (
                <div className="field">
                  <label className="label">Liste</label>
                  <select
                    className="select"
                    value={form.listType}
                    onChange={(e) => handleChange('listType', e.target.value)}
                  >
                    <option value="collection">Sammlung</option>
                    <option value="wishlist">Wunschliste</option>
                  </select>
                </div>
              ) : null}

              <div className="field">
                <label className="label">Edition</label>
                <select
                  className="select"
                  value={entryType === 'boxset' ? 'Boxset' : form.edition || 'Standard'}
                  onChange={(e) => handleChange('edition', e.target.value)}
                  disabled={entryType === 'boxset'}
                >
                  <option value="Standard">Standard</option>
                  <option value="Steelbook">Steelbook</option>
                  <option value="Mediabook">Mediabook</option>
                  <option value="Collector">Collector</option>
                  <option value="Boxset">Boxset</option>
                </select>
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
              )}

              <div className="field full">
                <label className="label">Notizen</label>
                <textarea
                  className="textarea"
                  value={form.notes || ''}
                  onChange={(e) => handleChange('notes', e.target.value)}
                  placeholder="Kurze Bemerkung zur Disc oder Edition…"
                />
              </div>
            </div>
          ) : null}

          <div className="form-footer">
            <button className="btn btn-secondary" type="button" onClick={onClose}>
              Abbrechen
            </button>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving
                ? 'Speichert…'
                : isEditing
                  ? 'Speichern'
                  : entryType === 'boxset'
                    ? form.listType === 'wishlist'
                      ? `Box auf Wunschliste${boxItems.length ? ` (${boxItems.length})` : ''}`
                      : `Box in Sammlung${boxItems.length ? ` (${boxItems.length})` : ''}`
                    : form.listType === 'wishlist'
                      ? 'Auf Wunschliste'
                      : 'Zur Sammlung'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
