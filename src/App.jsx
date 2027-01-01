import React, { useCallback, useEffect, useState } from 'react';
import {
  Disc3,
  Plus,
  Search,
  Settings,
  Server,
  Bookmark,
  LayoutGrid,
  List,
  Film,
  Check,
  Sparkles,
  Layers,
  Download,
  ArrowUpCircle,
  ExternalLink,
  Pencil,
  Trash2,
  ArrowRightLeft,
  X,
} from 'lucide-react';
import { api } from './api.js';
import { MovieCard, MovieRow } from './components/MovieCard.jsx';
import { MovieDetailDrawer } from './components/MovieDetailDrawer.jsx';
import { MovieFormModal } from './components/MovieFormModal.jsx';
import { JellyfinPanel } from './components/JellyfinPanel.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { SystemModal } from './components/SystemModal.jsx';

const FORMAT_FILTERS = [
  { key: 'all', label: 'Alle', Icon: null },
  { key: '4K UHD', label: '4K UHD', Icon: Sparkles },
  { key: 'Boxset', label: 'Boxsets', Icon: Layers },
];

const SERVER_SUBTABS = {
  filme: 'movies',
  serien: 'series',
  duplikate: 'duplicates',
  einmalig: 'watch-once',
  verkleinern: 'shrink',
};

const SERVER_MODE_TO_SLUG = {
  movies: 'filme',
  series: 'serien',
  duplicates: 'duplikate',
  'watch-once': 'einmalig',
  shrink: 'verkleinern',
};

function parseRoute(pathname) {
  const parts = String(pathname || '/')
    .toLowerCase()
    .split('/')
    .filter(Boolean);

  const head = parts[0] || '';
  if (head === 'wunschliste') {
    const movieId = parts[1] === 'film' && /^\d+$/.test(parts[2] || '') ? Number(parts[2]) : null;
    return { tab: 'wishlist', serverMode: 'movies', movieId };
  }
  if (head === 'server' || head === 'jellyfin') {
    const serverMode = SERVER_SUBTABS[parts[1]] || 'movies';
    return { tab: 'jellyfin', serverMode, movieId: null };
  }
  // Standard: /sammlung
  const movieId = parts[1] === 'film' && /^\d+$/.test(parts[2] || '') ? Number(parts[2]) : null;
  return { tab: 'collection', serverMode: 'movies', movieId };
}

function buildRoutePath(tab, serverMode = 'movies', movieId = null) {
  if (tab === 'wishlist') {
    return movieId ? `/wunschliste/film/${movieId}` : '/wunschliste';
  }
  if (tab === 'jellyfin') {
    const slug = SERVER_MODE_TO_SLUG[serverMode] || 'filme';
    return `/server/${slug}`;
  }
  return movieId ? `/sammlung/film/${movieId}` : '/sammlung';
}

export default function App() {
  const initialRoute = parseRoute(window.location.pathname);
  const [activeTab, setActiveTab] = useState(initialRoute.tab);
  const [serverMode, setServerMode] = useState(initialRoute.serverMode);
  const [pendingMovieId, setPendingMovieId] = useState(initialRoute.movieId);
  const [movies, setMovies] = useState([]);
  const [stats, setStats] = useState({
    collectionCount: 0,
    wishlistCount: 0,
    uhdCount: 0,
    avgImdbRating: null,
    totalRuntimeMinutes: 0,
    wishlistBudget: 0,
  });
  const [jellyfinStatus, setJellyfinStatus] = useState(null);
  const [jellyfinInitialQuery, setJellyfinInitialQuery] = useState('');

  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState('all');
  const [sort, setSort] = useState('created_desc');
  const [viewMode, setViewMode] = useState('grid');
  const [loading, setLoading] = useState(true);

  const [selectedMovie, setSelectedMovie] = useState(null);
  const [editingMovie, setEditingMovie] = useState(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showSystem, setShowSystem] = useState(false);
  const [contextMenu, setContextMenu] = useState(null); // { x, y, movie }
  const [toast, setToast] = useState(null);
  const [versionInfo, setVersionInfo] = useState(null);

  const notify = useCallback((message) => {
    setToast(message);
    setTimeout(() => setToast(null), 2600);
  }, []);

  const loadStatsAndStatus = useCallback(async () => {
    // Getrennt laden, damit ein langsames/nicht erreichbares Jellyfin niemals die Zähler blockiert
    api
      .getStats()
      .then((statsRes) => {
        if (statsRes && typeof statsRes.collectionCount === 'number') {
          setStats(statsRes);
        }
      })
      .catch(() => {
        setTimeout(() => {
          api.getStats().then(setStats).catch(() => {});
        }, 1200);
      });

    api
      .getJellyfinStatus()
      .then((jfRes) => {
        if (jfRes) setJellyfinStatus(jfRes);
      })
      .catch(() => {});
  }, []);

  const loadMovies = useCallback(async () => {
    if (activeTab === 'jellyfin') return;
    setLoading(true);
    try {
      const res = await api.getMovies({
        listType: activeTab,
        search: search.trim(),
        format: formatFilter,
        sort,
      });
      setMovies(res.items || []);
    } catch {
      notify('Filme konnten nicht geladen werden');
    } finally {
      setLoading(false);
    }
  }, [activeTab, search, formatFilter, sort, notify]);

  const navigate = useCallback((nextTab, nextServerMode = 'movies', nextMovieId = null, replace = false) => {
    setActiveTab(nextTab);
    if (nextTab === 'jellyfin') setServerMode(nextServerMode);
    const nextPath = buildRoutePath(nextTab, nextServerMode, nextMovieId);
    if (window.location.pathname !== nextPath) {
      window.history[replace ? 'replaceState' : 'pushState']({}, '', nextPath);
    }
  }, []);

  useEffect(() => {
    // Beim ersten Aufruf von "/" oder unbekanntem Pfad sauber auf die kanonische Route setzen
    const canonical = buildRoutePath(initialRoute.tab, initialRoute.serverMode, initialRoute.movieId);
    if (window.location.pathname !== canonical) {
      window.history.replaceState({}, '', canonical);
    }

    const onPopState = () => {
      const route = parseRoute(window.location.pathname);
      setActiveTab(route.tab);
      setServerMode(route.serverMode);
      setPendingMovieId(route.movieId);
      if (!route.movieId) setSelectedMovie(null);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!pendingMovieId || movies.length === 0) return;
    const match = movies.find((m) => m.id === pendingMovieId);
    if (match) {
      setSelectedMovie(match);
      setPendingMovieId(null);
    }
  }, [pendingMovieId, movies]);

  useEffect(() => {
    loadStatsAndStatus();
    api.getSystemVersion().then(setVersionInfo).catch(() => {});
  }, [loadStatsAndStatus]);

  // Tastaturkürzel: "/" oder "Leertaste" fokussiert Suche, "Esc" schließt Overlays oder leert Suche
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (contextMenu) {
          setContextMenu(null);
        } else if (showFormModal) {
          setShowFormModal(false);
          setEditingMovie(null);
        } else if (showSettings) {
          setShowSettings(false);
        } else if (showSystem) {
          setShowSystem(false);
        } else if (selectedMovie) {
          setSelectedMovie(null);
          navigate(activeTab, serverMode, null);
        } else if (search) {
          setSearch('');
          const activeInput = document.querySelector('main .search-input');
          activeInput?.blur?.();
        } else {
          const activeInput = document.querySelector('main .search-input');
          if (activeInput && document.activeElement === activeInput) {
            activeInput.blur();
          }
        }
        return;
      }

      if ((e.key === '/' || e.key === ' ') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const tag = e.target?.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          tag === 'BUTTON' ||
          tag === 'A' ||
          e.target?.isContentEditable
        ) {
          return;
        }
        if (showFormModal || showSettings || showSystem || selectedMovie || contextMenu) return;
        const input = document.querySelector('main .search-input');
        if (input) {
          e.preventDefault();
          input.focus();
          input.select?.();
        }
      }
    };

    const closeMenu = () => setContextMenu(null);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('click', closeMenu);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('click', closeMenu);
    };
  }, [showFormModal, showSettings, showSystem, selectedMovie, contextMenu, search, activeTab, serverMode, navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadMovies();
    }, 120);
    return () => clearTimeout(timer);
  }, [loadMovies]);

  const handleSaveMovie = async (payload) => {
    if (editingMovie?.id) {
      const updated = await api.updateMovie(editingMovie.id, payload);
      setSelectedMovie((prev) => (prev?.id === updated.id ? updated : prev));
      notify('Aktualisiert');
    } else {
      await api.createMovie(payload);
      if (payload.listType === 'wishlist' || payload.listType === 'collection') {
        navigate(payload.listType);
      }
      notify(payload.listType === 'wishlist' ? 'Auf Wunschliste gespeichert' : 'Zur Sammlung hinzugefügt');
    }
    setShowFormModal(false);
    setEditingMovie(null);
    await Promise.all([loadMovies(), loadStatsAndStatus()]);
  };

  const handleDeleteMovie = async (movie) => {
    if (!window.confirm(`„${movie.title}“ wirklich löschen?`)) return;
    await api.deleteMovie(movie.id);
    setSelectedMovie(null);
    notify('Film gelöscht');
    await Promise.all([loadMovies(), loadStatsAndStatus()]);
  };

  const handleMoveMovie = async (movie) => {
    const target = movie.listType === 'wishlist' ? 'collection' : 'wishlist';
    const updated = await api.moveMovie(movie.id, target);
    setSelectedMovie(null);
    notify(
      target === 'collection'
        ? `„${updated.title}“ in Sammlung verschoben`
        : `„${updated.title}“ auf Wunschliste verschoben`
    );
    await Promise.all([loadMovies(), loadStatsAndStatus()]);
  };

  const handleRefreshImdb = async (id) => {
    try {
      const { movie: updated } = await api.refreshMovieImdb(id);
      setSelectedMovie(updated);
      notify('Daten aktualisiert');
      loadMovies();
    } catch (err) {
      notify(err.message || 'Aktualisierung fehlgeschlagen');
    }
  };

  const handleSelectMovie = (movie) => {
    setSelectedMovie(movie);
    navigate(activeTab, serverMode, movie.id);
  };

  const handleCloseDrawer = () => {
    setSelectedMovie(null);
    navigate(activeTab, serverMode, null);
  };

  const handleContextMenu = (e, movie) => {
    const menuWidth = 220;
    const menuHeight = 280;
    const x = Math.min(e.clientX, window.innerWidth - menuWidth - 12);
    const y = Math.min(e.clientY, window.innerHeight - menuHeight - 12);
    setContextMenu({ x: Math.max(8, x), y: Math.max(8, y), movie });
  };

  const handleConvertToBoxset = async (movie) => {
    const updated = await api.convertToBoxset(movie.id);
    setSelectedMovie(updated);
    navigate(activeTab, serverMode, updated.id);
    notify(`„${updated.title}“ zur Filmbox erweitert`);
    loadMovies();
  };

  const handleCheckJellyfin = (title) => {
    setSelectedMovie(null);
    setJellyfinInitialQuery(title);
    navigate('jellyfin', 'movies', null);
  };

  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <nav className="nav-tabs" aria-label="Bereiche">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'collection' ? 'active' : ''}`}
              onClick={() => {
                setSelectedMovie(null);
                navigate('collection');
              }}
            >
              <Disc3 size={15} />
              Sammlung
              <span className="tab-count">{stats.collectionCount}</span>
            </button>

            <button
              type="button"
              className={`nav-tab ${activeTab === 'wishlist' ? 'active' : ''}`}
              onClick={() => {
                setSelectedMovie(null);
                navigate('wishlist');
              }}
            >
              <Bookmark size={15} />
              Wunschliste
              <span className="tab-count">{stats.wishlistCount}</span>
            </button>

            <button
              type="button"
              className={`nav-tab ${activeTab === 'jellyfin' ? 'active' : ''}`}
              onClick={() => {
                setSelectedMovie(null);
                setJellyfinInitialQuery('');
                navigate('jellyfin', serverMode);
              }}
            >
              <Server size={15} />
              Jellyfin
              <span
                className={`status-dot ${jellyfinStatus?.authenticated ? 'online' : ''}`}
                style={{ width: 6, height: 6 }}
              />
            </button>
          </nav>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-ghost"
              aria-label="Einstellungen"
              title="Einstellungen"
              onClick={() => setShowSettings(true)}
            >
              <Settings size={18} />
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingMovie(null);
                setShowFormModal(true);
              }}
            >
              <Plus size={16} /> Film
            </button>
          </div>
        </div>
      </header>

      <main className="main">
        {activeTab === 'jellyfin' ? (
          <JellyfinPanel
            initialQuery={jellyfinInitialQuery}
            initialMode={serverMode}
            onModeChange={(m) => navigate('jellyfin', m)}
            jellyfinStatus={jellyfinStatus}
            onOpenSettings={() => setShowSettings(true)}
            onNotify={notify}
          />
        ) : (
          <>
            <div className="page-header">
              <div className="page-title-row">
                <div className="page-title-icon">
                  {activeTab === 'collection' ? <Disc3 size={20} /> : <Bookmark size={20} />}
                </div>
                <div>
                  <h1 className="page-title">
                    {activeTab === 'collection' ? 'Meine Blu-rays' : 'Wunschliste'}
                  </h1>
                  <p className="page-subtitle">
                    {activeTab === 'collection'
                      ? 'Physische Sammlung — automatisch mit TMDb & IMDb verknüpft'
                      : 'Vorgemerkte Filme und Editionen mit Priorität'}
                  </p>
                </div>
              </div>
            </div>

            {activeTab === 'collection' ? (
              <section
                className="kpi-grid kpi-grid-2"
                aria-label="Sammlungs-Statistik"
              >
                <div className="kpi-card">
                  <div className="kpi-icon blue">
                    <Film size={19} />
                  </div>
                  <div className="kpi-content">
                    <div className="kpi-value">{stats.collectionCount}</div>
                    <div className="kpi-label">Filme & Boxen</div>
                  </div>
                </div>

                <div className="kpi-card">
                  <div className="kpi-icon gold">
                    <Sparkles size={19} />
                  </div>
                  <div className="kpi-content">
                    <div className="kpi-value">{stats.uhdCount}</div>
                    <div className="kpi-label">4K Ultra HD</div>
                  </div>
                </div>
              </section>
            ) : (
              <section className="kpi-grid" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
                <div className="kpi-card">
                  <div className="kpi-icon violet">
                    <Bookmark size={19} />
                  </div>
                  <div className="kpi-content">
                    <div className="kpi-value">{stats.wishlistCount}</div>
                    <div className="kpi-label">Vorgemerkte Titel</div>
                  </div>
                </div>
              </section>
            )}

            <div className="toolbar">
              <div className="search-box">
                <Search size={15} />
                <input
                  className={`input search-input ${search ? 'has-clear' : ''}`}
                  placeholder="Titel, Regie oder Genre filtern…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search ? (
                  <button
                    type="button"
                    className="search-clear"
                    onClick={() => setSearch('')}
                    aria-label="Suche leeren"
                  >
                    <X size={14} />
                  </button>
                ) : null}
              </div>

              <div className="toolbar-right">
                <div className="filter-pills">
                  {FORMAT_FILTERS.map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      className={`pill ${formatFilter === key ? 'active' : ''}`}
                      onClick={() => setFormatFilter(key)}
                    >
                      {Icon ? <Icon size={12} /> : null}
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  className="select sort-select"
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  aria-label="Sortierung"
                >
                  <option value="created_desc">Reihenfolge</option>
                  <option value="title_asc">Titel A–Z</option>
                  <option value="year_desc">Jahr (neu zuerst)</option>
                  <option value="rating_desc">Beste Bewertung</option>
                  {activeTab === 'wishlist' ? (
                    <option value="priority_desc">Priorität</option>
                  ) : null}
                </select>

                <div className="view-toggle">
                  <button
                    type="button"
                    className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                    onClick={() => setViewMode('grid')}
                    title="Rasteransicht"
                  >
                    <LayoutGrid size={15} />
                  </button>
                  <button
                    type="button"
                    className={`view-btn ${viewMode === 'list' ? 'active' : ''}`}
                    onClick={() => setViewMode('list')}
                    title="Listenansicht"
                  >
                    <List size={15} />
                  </button>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="empty-state" style={{ borderStyle: 'solid', borderColor: 'var(--border)' }}>
                <p>Lade Filme…</p>
              </div>
            ) : movies.length === 0 ? (
              <div className="empty-state">
                <Film size={32} strokeWidth={1.5} />
                <h3>Keine Filme gefunden</h3>
                <p>
                  {search || formatFilter !== 'all'
                    ? 'Passe Suche oder Formatfilter an.'
                    : activeTab === 'collection'
                      ? 'Füge deine erste Blu-ray hinzu — direkt mit TMDb- & IMDb-Suche.'
                      : 'Setze Filme auf deine Wunschliste, um sie im Blick zu behalten.'}
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setEditingMovie(null);
                    setShowFormModal(true);
                  }}
                >
                  <Plus size={15} /> Film hinzufügen
                </button>
              </div>
            ) : viewMode === 'grid' ? (
              <div className="movie-grid">
                {movies.map((movie) => (
                  <MovieCard
                    key={movie.id}
                    movie={movie}
                    onClick={handleSelectMovie}
                    onContextMenu={handleContextMenu}
                  />
                ))}
              </div>
            ) : (
              <div className="movie-list">
                {movies.map((movie) => (
                  <MovieRow
                    key={movie.id}
                    movie={movie}
                    onClick={handleSelectMovie}
                    onContextMenu={handleContextMenu}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      <footer className="app-footer">
        <div className="footer-left">
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
            v{versionInfo?.currentVersion || '1.0.0'}
          </span>
          {versionInfo?.updateAvailable ? (
            <button
              type="button"
              onClick={() => setShowSystem(true)}
              className="footer-update"
              style={{ cursor: 'pointer' }}
              title="Backup, Migration & Update öffnen"
            >
              <ArrowUpCircle size={12} />
              Update verfügbar (v{versionInfo.latestVersion})
            </button>
          ) : versionInfo?.repoUrl ? (
            <a
              href={versionInfo.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="footer-link"
              title="GitHub Repository"
            >
              <ExternalLink size={11} />
              GitHub
            </a>
          ) : null}
        </div>

        <div className="footer-right">
          <button
            type="button"
            className="footer-link"
            style={{ background: 'transparent', cursor: 'pointer', fontSize: 12 }}
            onClick={() => setShowSystem(true)}
            title="Backups, Migrationen & Update verwalten"
          >
            <Download size={12} />
            Backup & Update
          </button>
        </div>
      </footer>

      {selectedMovie ? (
        <MovieDetailDrawer
          movie={selectedMovie}
          onClose={handleCloseDrawer}
          onEdit={(movie) => {
            setEditingMovie(movie);
            setShowFormModal(true);
          }}
          onDelete={handleDeleteMovie}
          onMove={handleMoveMovie}
          onRefreshImdb={handleRefreshImdb}
          onCheckJellyfin={handleCheckJellyfin}
          onMovieUpdated={(updated) => {
            setSelectedMovie(updated);
            loadMovies();
          }}
        />
      ) : null}

      {showFormModal ? (
        <MovieFormModal
          initialMovie={editingMovie}
          defaultListType={activeTab === 'wishlist' ? 'wishlist' : 'collection'}
          onClose={() => {
            setShowFormModal(false);
            setEditingMovie(null);
          }}
          onSave={handleSaveMovie}
        />
      ) : null}

      {showSettings ? (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          onSaved={(newStatus) => {
            setJellyfinStatus(newStatus);
            notify(
              newStatus?.authenticated
                ? 'Jellyfin erfolgreich verbunden'
                : 'Einstellungen gespeichert'
            );
          }}
        />
      ) : null}

      {showSystem ? (
        <SystemModal
          versionInfo={versionInfo}
          onClose={() => setShowSystem(false)}
          onDataChanged={() => {
            loadMovies();
            loadStatsAndStatus();
            api.getSystemVersion(false).then(setVersionInfo).catch(() => {});
          }}
          onNotify={notify}
        />
      ) : null}

      {contextMenu ? (
        <div
          className="context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="context-menu-header">{contextMenu.movie.title}</div>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              handleSelectMovie(contextMenu.movie);
              setContextMenu(null);
            }}
          >
            <Film size={14} /> Details öffnen
          </button>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              setEditingMovie(contextMenu.movie);
              setShowFormModal(true);
              setContextMenu(null);
            }}
          >
            <Pencil size={14} /> Bearbeiten
          </button>
          {!(
            contextMenu.movie.edition === 'Boxset' ||
            contextMenu.movie.format === 'Boxset' ||
            (contextMenu.movie.boxsetItems?.length || 0) > 0
          ) ? (
            <button
              type="button"
              className="context-menu-item"
              onClick={() => {
                handleConvertToBoxset(contextMenu.movie);
                setContextMenu(null);
              }}
            >
              <Layers size={14} /> Zur Filmbox erweitern
            </button>
          ) : null}
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              handleMoveMovie(contextMenu.movie);
              setContextMenu(null);
            }}
          >
            <ArrowRightLeft size={14} />
            {contextMenu.movie.listType === 'wishlist' ? 'In Sammlung' : 'Auf Wunschliste'}
          </button>
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              handleCheckJellyfin(contextMenu.movie.title);
              setContextMenu(null);
            }}
          >
            <Server size={14} /> In Jellyfin suchen
          </button>
          <button
            type="button"
            className="context-menu-item danger"
            onClick={() => {
              handleDeleteMovie(contextMenu.movie);
              setContextMenu(null);
            }}
          >
            <Trash2 size={14} /> Löschen
          </button>
        </div>
      ) : null}

      {toast ? (
        <div className="toast">
          <Check size={15} color="#34d399" />
          {toast}
        </div>
      ) : null}
    </div>
  );
}
