import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new DatabaseSync(config.dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS movies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    original_title TEXT,
    year INTEGER,
    imdb_id TEXT,
    imdb_rating REAL,
    imdb_votes TEXT,
    runtime_minutes INTEGER,
    genre TEXT,
    director TEXT,
    actors TEXT,
    plot TEXT,
    poster_url TEXT,
    list_type TEXT NOT NULL CHECK(list_type IN ('collection', 'wishlist')) DEFAULT 'collection',
    format TEXT NOT NULL DEFAULT 'Blu-ray',
    edition TEXT,
    audio_format TEXT,
    shelf_location TEXT,
    priority TEXT CHECK(priority IN ('high', 'medium', 'low')) DEFAULT 'medium',
    target_price REAL,
    watched INTEGER NOT NULL DEFAULT 0,
    personal_rating REAL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_movies_list_type ON movies(list_type);
  CREATE INDEX IF NOT EXISTS idx_movies_imdb_id ON movies(imdb_id);

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS imdb_cache (
    imdb_id TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    cached_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS boxset_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    boxset_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    year INTEGER,
    imdb_id TEXT,
    poster_url TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (boxset_id) REFERENCES movies(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_boxset_items_boxset_id ON boxset_items(boxset_id);
`);

const SEED_MOVIES = [
  {
    title: 'Dune: Part Two',
    year: 2024,
    imdb_id: 'tt15239678',
    imdb_rating: 8.5,
    runtime_minutes: 166,
    genre: 'Sci-Fi, Adventure, Drama',
    director: 'Denis Villeneuve',
    actors: 'Timothée Chalamet, Zendaya, Rebecca Ferguson',
    plot: 'Paul Atreides verbündet sich mit Chani und den Fremen, um Rache an den Verschwörern zu nehmen, die seine Familie zerstört haben.',
    poster_url: 'https://m.media-amazon.com/images/M/MV5BNTc0YmQxMjEtODI5MC00NjFiLTlkMWUtOGQ5NjFmYWUyZGJhXkEyXkFqcGc@._V1_SX300.jpg',
    list_type: 'collection',
    format: '4K UHD',
    edition: 'Steelbook',
    audio_format: 'Dolby Atmos',
    shelf_location: 'Regal A · Fach 1',
    watched: 1,
    notes: 'Referenz-Bildqualität und gewaltiger Ton.',
  },
  {
    title: 'Blade Runner 2049',
    year: 2017,
    imdb_id: 'tt1856101',
    imdb_rating: 8.0,
    runtime_minutes: 164,
    genre: 'Sci-Fi, Thriller, Drama',
    director: 'Denis Villeneuve',
    actors: 'Ryan Gosling, Harrison Ford, Ana de Armas',
    plot: 'Ein junger Blade Runner deckt ein lange verborgenes Geheimnis auf, das die Überreste der Gesellschaft ins Chaos stürzen könnte.',
    poster_url: 'https://m.media-amazon.com/images/M/MV5BNzA1Njg4NzYxOV5BMl5BanBnXkFtZTgwODk5NjU3MzI@._V1_SX300.jpg',
    list_type: 'collection',
    format: '4K UHD',
    edition: 'Standard',
    audio_format: 'Dolby Atmos',
    shelf_location: 'Regal A · Fach 1',
    watched: 1,
    notes: '',
  },
  {
    title: 'Oppenheimer',
    year: 2023,
    imdb_id: 'tt15398776',
    imdb_rating: 8.3,
    runtime_minutes: 180,
    genre: 'Biography, Drama, History',
    director: 'Christopher Nolan',
    actors: 'Cillian Murphy, Emily Blunt, Matt Damon',
    plot: 'Die Geschichte von J. Robert Oppenheimer und seiner Rolle bei der Entwicklung der Atombombe.',
    poster_url: 'https://m.media-amazon.com/images/M/MV5BN2JkMDc5MGQtZjg3YS00NmFiLWIyZmQtZTJmNTM5MjVmYTQ4XkEyXkFqcGc@._V1_SX300.jpg',
    list_type: 'collection',
    format: '4K UHD',
    edition: 'Steelbook',
    audio_format: 'DTS-HD MA 5.1',
    shelf_location: 'Regal A · Fach 2',
    watched: 1,
    notes: 'IMAX-Wechselformat auf Disc.',
  },
  {
    title: 'Interstellar',
    year: 2014,
    imdb_id: 'tt0816692',
    imdb_rating: 8.7,
    runtime_minutes: 169,
    genre: 'Sci-Fi, Adventure, Drama',
    director: 'Christopher Nolan',
    actors: 'Matthew McConaughey, Anne Hathaway, Jessica Chastain',
    plot: 'Ein Team von Forschern reist durch ein Wurmloch im All, um das Überleben der Menschheit zu sichern.',
    poster_url: 'https://m.media-amazon.com/images/M/MV5BYzdjMDAxZGItMjI2My00ODA1LTlkNzItOWFjMDU5ZDJlYWY3XkEyXkFqcGc@._V1_SX300.jpg',
    list_type: 'collection',
    format: '4K UHD',
    edition: 'Standard',
    audio_format: 'DTS-HD MA 5.1',
    shelf_location: 'Regal A · Fach 2',
    watched: 1,
    notes: '',
  },
  {
    title: 'Parasite',
    year: 2019,
    imdb_id: 'tt6751668',
    imdb_rating: 8.5,
    runtime_minutes: 132,
    genre: 'Thriller, Drama, Comedy',
    director: 'Bong Joon-ho',
    actors: 'Song Kang-ho, Lee Sun-kyun, Cho Yeo-jeong',
    plot: 'Die verarmte Familie Kim schleicht sich nach und nach in das Leben der wohlhabenden Familie Park ein.',
    poster_url: 'https://m.media-amazon.com/images/M/MV5BYjk1Y2U4MjQtY2ZiNS00OWQyLWI3MmYtZWUwNmRjYWRiNWNhXkEyXkFqcGc@._V1_SX300.jpg',
    list_type: 'collection',
    format: 'Blu-ray',
    edition: 'Mediabook',
    audio_format: 'DTS-HD MA 5.1',
    shelf_location: 'Regal B · Fach 1',
    watched: 1,
    notes: '',
  },
  {
    title: 'The Godfather',
    year: 1972,
    imdb_id: 'tt0068646',
    imdb_rating: 9.2,
    runtime_minutes: 175,
    genre: 'Crime, Drama',
    director: 'Francis Ford Coppola',
    actors: 'Marlon Brando, Al Pacino, James Caan',
    plot: 'Das alternde Oberhaupt einer Mafia-Dynastie überträgt die Kontrolle über sein Imperium seinem widerstrebenden jüngsten Sohn.',
    poster_url: 'https://m.media-amazon.com/images/M/MV5BNGEwYjgwOGQtYjg5ZS00Njc1LTk2ZGEtM2QwZWQ2NjdhZTE5XkEyXkFqcGc@._V1_SX300.jpg',
    list_type: 'wishlist',
    format: '4K UHD',
    edition: 'Boxset',
    audio_format: 'Dolby TrueHD 5.1',
    priority: 'high',
    target_price: 49.99,
    watched: 1,
    notes: '50th Anniversary Collector Edition Trilogie.',
  },
  {
    title: 'Heat',
    year: 1995,
    imdb_id: 'tt0113277',
    imdb_rating: 8.3,
    runtime_minutes: 170,
    genre: 'Crime, Drama, Thriller',
    director: 'Michael Mann',
    actors: 'Al Pacino, Robert De Niro, Val Kilmer',
    plot: 'Ein Meisterdieb und ein besessener Polizist liefern sich in Los Angeles ein unerbittliches Duell.',
    poster_url: 'https://m.media-amazon.com/images/M/MV5BMTkxYjU1OTMtYWViZC00ZjAzLWI3MDktZGQ2N2VmMjVjNDRlXkEyXkFqcGc@._V1_SX300.jpg',
    list_type: 'wishlist',
    format: '4K UHD',
    edition: 'Steelbook',
    audio_format: 'DTS-HD MA 5.1',
    priority: 'medium',
    target_price: 24.99,
    watched: 0,
    notes: '',
  },
];

const countRow = db.prepare('SELECT COUNT(*) as count FROM movies').get();
if (countRow.count === 0) {
  const insert = db.prepare(`
    INSERT INTO movies (
      title, year, imdb_id, imdb_rating, runtime_minutes, genre, director, actors,
      plot, poster_url, list_type, format, edition, audio_format, shelf_location,
      priority, target_price, watched, notes
    ) VALUES (
      @title, @year, @imdb_id, @imdb_rating, @runtime_minutes, @genre, @director, @actors,
      @plot, @poster_url, @list_type, @format, @edition, @audio_format, @shelf_location,
      @priority, @target_price, @watched, @notes
    )
  `);

  db.exec('BEGIN');
  try {
    for (const m of SEED_MOVIES) {
      insert.run({
        title: m.title,
        year: m.year ?? null,
        imdb_id: m.imdb_id ?? null,
        imdb_rating: m.imdb_rating ?? null,
        runtime_minutes: m.runtime_minutes ?? null,
        genre: m.genre ?? null,
        director: m.director ?? null,
        actors: m.actors ?? null,
        plot: m.plot ?? null,
        poster_url: m.poster_url ?? null,
        list_type: m.list_type,
        format: m.format ?? 'Blu-ray',
        edition: m.edition ?? null,
        audio_format: m.audio_format ?? null,
        shelf_location: m.shelf_location ?? null,
        priority: m.priority ?? 'medium',
        target_price: m.target_price ?? null,
        watched: m.watched ?? 0,
        notes: m.notes ?? null,
      });
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getSetting(key, fallback = '') {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `).run(key, String(value ?? ''));
}

export function getEffectiveConfig() {
  const dbTmdb = getSetting('tmdb_api_key', '');
  const dbOmdb = getSetting('omdb_api_key', '');
  const dbJfUrl = getSetting('jellyfin_url', '');
  const dbJfKey = getSetting('jellyfin_api_key', '');
  const dbDiscord = getSetting('discord_webhook_url', '');
  const dbPanelUrl = getSetting('panel_url', '');

  return {
    tmdbApiKey: (dbTmdb || config.tmdbApiKey || '').trim(),
    omdbApiKey: (dbOmdb || config.omdbApiKey || '').trim(),
    jellyfinUrl: (dbJfUrl || config.jellyfinUrl || '').trim().replace(/\/+$/, ''),
    jellyfinApiKey: (dbJfKey || config.jellyfinApiKey || '').trim(),
    discordWebhookUrl: (dbDiscord || config.discordWebhookUrl || '').trim(),
    panelUrl: (dbPanelUrl || config.panelUrl || '').trim().replace(/\/+$/, ''),
  };
}

// ---------- Backup & Non-Destructive Migration System ----------

export const BACKUPS_DIR = path.join(path.dirname(config.dbPath), 'backups');
fs.mkdirSync(BACKUPS_DIR, { recursive: true });

function safeTimestamp() {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

const MAX_BACKUPS = 10;

function rotateBackups(maxKeep = MAX_BACKUPS) {
  const existing = listBackups();
  if (existing.length <= maxKeep) return [];
  const toDelete = existing.slice(maxKeep);
  const removed = [];
  for (const item of toDelete) {
    try {
      fs.unlinkSync(path.join(BACKUPS_DIR, item.filename));
      removed.push(item.filename);
    } catch {
      // ignore individual unlink errors
    }
  }
  return removed;
}

export function createBackup(reason = 'manual') {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  db.exec('PRAGMA wal_checkpoint(TRUNCATE);');

  const safeReason = String(reason).replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'manual';
  const filename = `bluray-backup-${safeTimestamp()}-${safeReason}.db`;
  const destPath = path.join(BACKUPS_DIR, filename);

  fs.copyFileSync(config.dbPath, destPath);
  const stat = fs.statSync(destPath);
  const pruned = rotateBackups(MAX_BACKUPS);

  return {
    filename,
    sizeBytes: stat.size,
    createdAt: stat.mtime.toISOString(),
    reason: safeReason,
    prunedCount: pruned.length,
  };
}

export function listBackups() {
  if (!fs.existsSync(BACKUPS_DIR)) return [];
  return fs
    .readdirSync(BACKUPS_DIR)
    .filter((name) => name.endsWith('.db') && !name.includes('..'))
    .map((filename) => {
      const stat = fs.statSync(path.join(BACKUPS_DIR, filename));
      return {
        filename,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getBackupFilePath(filename) {
  const clean = path.basename(String(filename || ''));
  if (!clean || !clean.endsWith('.db')) return null;
  const fullPath = path.join(BACKUPS_DIR, clean);
  if (!fs.existsSync(fullPath)) return null;
  return fullPath;
}

// Additiv, idempotent und niemals destruktiv (löscht niemals bestehende Filme!)
const MIGRATIONS = [
  {
    version: 1,
    name: 'baseline_movies_settings_cache',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS movies (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          title TEXT NOT NULL,
          original_title TEXT,
          year INTEGER,
          imdb_id TEXT,
          imdb_rating REAL,
          imdb_votes TEXT,
          runtime_minutes INTEGER,
          genre TEXT,
          director TEXT,
          actors TEXT,
          plot TEXT,
          poster_url TEXT,
          list_type TEXT NOT NULL CHECK(list_type IN ('collection', 'wishlist')) DEFAULT 'collection',
          format TEXT NOT NULL DEFAULT '4K UHD',
          edition TEXT,
          audio_format TEXT,
          shelf_location TEXT,
          priority TEXT CHECK(priority IN ('high', 'medium', 'low')) DEFAULT 'medium',
          target_price REAL,
          watched INTEGER NOT NULL DEFAULT 0,
          personal_rating REAL,
          notes TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE INDEX IF NOT EXISTS idx_movies_list_type ON movies(list_type);
        CREATE INDEX IF NOT EXISTS idx_movies_imdb_id ON movies(imdb_id);
        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL DEFAULT '',
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS imdb_cache (
          imdb_id TEXT PRIMARY KEY,
          payload TEXT NOT NULL,
          cached_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
    },
  },
  {
    version: 2,
    name: 'boxset_items_table',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS boxset_items (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          boxset_id INTEGER NOT NULL,
          title TEXT NOT NULL,
          year INTEGER,
          imdb_id TEXT,
          poster_url TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (boxset_id) REFERENCES movies(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_boxset_items_boxset_id ON boxset_items(boxset_id);
      `);
    },
  },
  {
    version: 3,
    name: 'jellyfin_watch_once_table',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS jellyfin_watch_once (
          jellyfin_id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          year INTEGER,
          size_bytes INTEGER NOT NULL DEFAULT 0,
          quality TEXT,
          hdr TEXT,
          file_path TEXT,
          poster_url TEXT,
          web_url TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
    },
  },
  {
    version: 4,
    name: 'jellyfin_shrink_table',
    up: (database) => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS jellyfin_shrink (
          jellyfin_id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          year INTEGER,
          size_bytes INTEGER NOT NULL DEFAULT 0,
          quality TEXT,
          hdr TEXT,
          file_path TEXT,
          poster_url TEXT,
          web_url TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
      `);
    },
  },
];

// Prüft alle Tabellen & Spalten und ergänzt fehlende Spalten automatisch (non-destruktiv).
// Wichtig für Restores aus älteren/anderen Versionen!
const EXPECTED_COLUMNS = {
  movies: [
    ['original_title', 'TEXT'],
    ['year', 'INTEGER'],
    ['imdb_id', 'TEXT'],
    ['imdb_rating', 'REAL'],
    ['imdb_votes', 'TEXT'],
    ['runtime_minutes', 'INTEGER'],
    ['genre', 'TEXT'],
    ['director', 'TEXT'],
    ['actors', 'TEXT'],
    ['plot', 'TEXT'],
    ['poster_url', 'TEXT'],
    ['list_type', "TEXT NOT NULL DEFAULT 'collection'"],
    ['format', "TEXT NOT NULL DEFAULT '4K UHD'"],
    ['edition', 'TEXT'],
    ['audio_format', 'TEXT'],
    ['shelf_location', 'TEXT'],
    ['priority', "TEXT DEFAULT 'medium'"],
    ['target_price', 'REAL'],
    ['watched', 'INTEGER NOT NULL DEFAULT 0'],
    ['personal_rating', 'REAL'],
    ['notes', 'TEXT'],
    ['created_at', "TEXT NOT NULL DEFAULT (datetime('now'))"],
    ['updated_at', "TEXT NOT NULL DEFAULT (datetime('now'))"],
  ],
  boxset_items: [
    ['year', 'INTEGER'],
    ['imdb_id', 'TEXT'],
    ['poster_url', 'TEXT'],
    ['sort_order', 'INTEGER NOT NULL DEFAULT 0'],
    ['created_at', "TEXT NOT NULL DEFAULT (datetime('now'))"],
  ],
  jellyfin_watch_once: [
    ['year', 'INTEGER'],
    ['size_bytes', 'INTEGER NOT NULL DEFAULT 0'],
    ['quality', 'TEXT'],
    ['hdr', 'TEXT'],
    ['file_path', 'TEXT'],
    ['poster_url', 'TEXT'],
    ['web_url', 'TEXT'],
    ['created_at', "TEXT NOT NULL DEFAULT (datetime('now'))"],
  ],
  jellyfin_shrink: [
    ['year', 'INTEGER'],
    ['size_bytes', 'INTEGER NOT NULL DEFAULT 0'],
    ['quality', 'TEXT'],
    ['hdr', 'TEXT'],
    ['file_path', 'TEXT'],
    ['poster_url', 'TEXT'],
    ['web_url', 'TEXT'],
    ['created_at', "TEXT NOT NULL DEFAULT (datetime('now'))"],
  ],
};

export function ensureSchemaIntegrity() {
  const addedColumns = [];
  for (const [table, columns] of Object.entries(EXPECTED_COLUMNS)) {
    const exists = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name = ?")
      .get(table);
    if (!exists) continue;

    const existingCols = new Set(
      db
        .prepare(`PRAGMA table_info(${table})`)
        .all()
        .map((c) => c.name)
    );

    for (const [colName, colDef] of columns) {
      if (!existingCols.has(colName)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${colName} ${colDef};`);
        addedColumns.push(`${table}.${colName}`);
      }
    }
  }
  return addedColumns;
}

export function runMigrations() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const appliedRows = db.prepare('SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC').all();
  const appliedSet = new Set(appliedRows.map((r) => r.version));
  const pending = MIGRATIONS.filter((m) => !appliedSet.has(m.version));

  let backupCreated = null;
  const newlyApplied = [];

  if (pending.length > 0) {
    // Vor jeder neuen Schema-Migration automatisch ein Sicherheitsbackup anlegen
    const movieCount = db.prepare('SELECT COUNT(*) as c FROM movies').get()?.c || 0;
    if (movieCount > 0) {
      backupCreated = createBackup('pre-migration');
    }

    for (const mig of pending) {
      db.exec('BEGIN');
      try {
        mig.up(db);
        db.prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)').run(mig.version, mig.name);
        db.exec('COMMIT');
        newlyApplied.push({ version: mig.version, name: mig.name });
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  }

  // Immer sicherstellen, dass keine erwartete Spalte fehlt (z. B. nach Restore aus älterer Version)
  const addedColumns = ensureSchemaIntegrity();

  const allApplied = db.prepare('SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC').all();
  return {
    currentSchemaVersion: allApplied.length ? allApplied[allApplied.length - 1].version : 0,
    latestSchemaVersion: MIGRATIONS[MIGRATIONS.length - 1].version,
    applied: allApplied,
    newlyApplied,
    addedColumns,
    backupCreated,
  };
}

export function getMigrationStatus() {
  const applied = db
    .prepare('SELECT version, name, applied_at FROM schema_migrations ORDER BY version ASC')
    .all();
  const appliedSet = new Set(applied.map((r) => r.version));
  const pending = MIGRATIONS.filter((m) => !appliedSet.has(m.version)).map((m) => ({
    version: m.version,
    name: m.name,
  }));

  return {
    currentSchemaVersion: applied.length ? applied[applied.length - 1].version : 0,
    latestSchemaVersion: MIGRATIONS[MIGRATIONS.length - 1].version,
    applied,
    pending,
    movieCount: db.prepare('SELECT COUNT(*) as c FROM movies').get()?.c || 0,
    boxsetItemCount: db.prepare('SELECT COUNT(*) as c FROM boxset_items').get()?.c || 0,
  };
}

export function getWatchOnceIds() {
  try {
    const rows = db.prepare('SELECT jellyfin_id FROM jellyfin_watch_once').all();
    return new Set(rows.map((r) => r.jellyfin_id));
  } catch {
    return new Set();
  }
}

export function getShrinkIds() {
  try {
    const rows = db.prepare('SELECT jellyfin_id FROM jellyfin_shrink').all();
    return new Set(rows.map((r) => r.jellyfin_id));
  } catch {
    return new Set();
  }
}

export function getDataCounts() {
  const safeCount = (sql) => {
    try {
      return Number(db.prepare(sql).get()?.c) || 0;
    } catch {
      return 0;
    }
  };
  return {
    collection: safeCount("SELECT COUNT(*) as c FROM movies WHERE list_type = 'collection'"),
    wishlist: safeCount("SELECT COUNT(*) as c FROM movies WHERE list_type = 'wishlist'"),
    moviesTotal: safeCount('SELECT COUNT(*) as c FROM movies'),
    boxsetItems: safeCount('SELECT COUNT(*) as c FROM boxset_items'),
    watchOnce: safeCount('SELECT COUNT(*) as c FROM jellyfin_watch_once'),
    shrink: safeCount('SELECT COUNT(*) as c FROM jellyfin_shrink'),
  };
}

export function restoreFromBackupFile(srcPath) {
  if (!srcPath || !fs.existsSync(srcPath)) {
    throw new Error('Backup-Datei nicht gefunden.');
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec(`ATTACH DATABASE '${srcPath.replace(/'/g, "''")}' AS bak;`);
  try {
    db.exec('BEGIN');
    const tables = ['movies', 'boxset_items', 'settings', 'imdb_cache', 'jellyfin_watch_once', 'jellyfin_shrink'];
    for (const tbl of tables) {
      const existsInBak = db
        .prepare("SELECT name FROM bak.sqlite_master WHERE type='table' AND name = ?")
        .get(tbl);
      if (!existsInBak) continue;

      const bakCols = db
        .prepare(`PRAGMA bak.table_info(${tbl})`)
        .all()
        .map((c) => c.name);
      const mainCols = db
        .prepare(`PRAGMA main.table_info(${tbl})`)
        .all()
        .map((c) => c.name);
      const common = bakCols.filter((c) => mainCols.includes(c));
      if (!common.length) continue;

      const colList = common.join(', ');
      db.exec(`DELETE FROM main.${tbl};`);
      db.exec(`INSERT INTO main.${tbl} (${colList}) SELECT ${colList} FROM bak.${tbl};`);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  } finally {
    db.exec('DETACH DATABASE bak;');
    db.exec('PRAGMA foreign_keys = ON;');
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
  }
}

export function restoreBackup(filename) {
  const srcPath = getBackupFilePath(filename);
  if (!srcPath) {
    throw new Error('Backup-Datei nicht gefunden.');
  }

  // Immer erst den aktuellen Stand sichern, bevor wiederhergestellt wird
  const safetyBackup = createBackup('pre-restore');
  restoreFromBackupFile(srcPath);
  const migrationResult = runMigrations();
  return { safetyBackup, migrationResult, counts: getDataCounts() };
}

export function verifyCountsNotReduced(before, after) {
  const lost = [];
  for (const key of ['collection', 'wishlist', 'moviesTotal', 'boxsetItems', 'watchOnce', 'shrink']) {
    if ((after?.[key] || 0) < (before?.[key] || 0)) {
      lost.push(`${key}: ${before[key]} → ${after[key]}`);
    }
  }
  return { ok: lost.length === 0, lost };
}

// Beim Serverstart sofort non-destruktiv migrieren
runMigrations();
