import { Router } from 'express';
import { db, getEffectiveConfig } from '../db.js';
import { getImdbTitle } from '../services/imdbService.js';

const router = Router();

const ALLOWED_LIST_TYPES = new Set(['collection', 'wishlist']);
const ALLOWED_PRIORITIES = new Set(['high', 'medium', 'low']);
const ALLOWED_SORTS = {
  created_desc: 'created_at DESC',
  title_asc: 'lower(title) ASC',
  year_desc: 'COALESCE(year, 0) DESC, lower(title) ASC',
  rating_desc: 'COALESCE(imdb_rating, 0) DESC, lower(title) ASC',
  priority_desc: "CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, lower(title) ASC",
};

function toBoxsetItemResponse(row) {
  return {
    id: row.id,
    boxsetId: row.boxset_id,
    title: row.title,
    year: row.year,
    imdbId: row.imdb_id,
    imdbUrl: row.imdb_id ? `https://www.imdb.com/title/${row.imdb_id}/` : null,
    posterUrl: row.poster_url,
    sortOrder: row.sort_order,
  };
}

function attachBoxsetItems(movies, searchTerm = '') {
  if (!movies.length) return [];
  const ids = movies.map((m) => m.id);
  const placeholders = ids.map(() => '?').join(',');
  const itemRows = db
    .prepare(
      `SELECT * FROM boxset_items WHERE boxset_id IN (${placeholders}) ORDER BY sort_order ASC, year ASC, id ASC`
    )
    .all(...ids);

  const grouped = new Map();
  for (const row of itemRows) {
    if (!grouped.has(row.boxset_id)) grouped.set(row.boxset_id, []);
    grouped.get(row.boxset_id).push(toBoxsetItemResponse(row));
  }

  const q = String(searchTerm || '').trim().toLowerCase();

  return movies.map((m) => {
    const boxsetItems = grouped.get(m.id) || [];
    const matchedBoxsetItems = q
      ? boxsetItems.filter(
          (it) =>
            (it.title || '').toLowerCase().includes(q) ||
            (it.imdbId || '').toLowerCase().includes(q)
        )
      : [];

    return {
      ...m,
      boxsetItems,
      matchedBoxsetItem: matchedBoxsetItems[0] || null,
      matchedBoxsetItems,
    };
  });
}

function toMovieResponse(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    originalTitle: row.original_title,
    year: row.year,
    imdbId: row.imdb_id,
    imdbUrl: row.imdb_id ? `https://www.imdb.com/title/${row.imdb_id}/` : null,
    imdbRating: row.imdb_rating,
    imdbVotes: row.imdb_votes,
    runtimeMinutes: row.runtime_minutes,
    genre: row.genre,
    director: row.director,
    actors: row.actors,
    plot: row.plot,
    posterUrl: row.poster_url,
    listType: row.list_type,
    format: row.format,
    edition: row.edition,
    audioFormat: row.audio_format,
    shelfLocation: row.shelf_location,
    priority: row.priority,
    targetPrice: row.target_price,
    watched: Boolean(row.watched),
    personalRating: row.personal_rating,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function cleanOptionalText(val) {
  if (val === undefined || val === null) return null;
  const trimmed = String(val).trim();
  return trimmed.length ? trimmed : null;
}

function cleanOptionalNumber(val) {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function parsePositiveId(raw) {
  if (!/^\d+$/.test(String(raw || ''))) return null;
  const num = Number(raw);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

// GET /api/stats
router.get('/stats', (_req, res) => {
  const summary = db
    .prepare(
      `SELECT
        SUM(CASE WHEN list_type = 'collection' THEN 1 ELSE 0 END) AS collection_count,
        SUM(CASE WHEN list_type = 'wishlist' THEN 1 ELSE 0 END) AS wishlist_count,
        SUM(CASE WHEN list_type = 'collection' AND format = '4K UHD' THEN 1 ELSE 0 END) AS uhd_count,
        SUM(CASE WHEN list_type = 'collection' AND (format = 'Boxset' OR edition = 'Boxset') THEN 1 ELSE 0 END) AS boxset_count,
        SUM(CASE WHEN list_type = 'collection' AND watched = 1 THEN 1 ELSE 0 END) AS watched_count,
        ROUND(AVG(CASE WHEN list_type = 'collection' AND imdb_rating IS NOT NULL THEN imdb_rating END), 1) AS avg_imdb_rating,
        COALESCE(SUM(CASE WHEN list_type = 'collection' THEN runtime_minutes ELSE 0 END), 0) AS total_runtime_minutes,
        COALESCE(SUM(CASE WHEN list_type = 'wishlist' THEN target_price ELSE 0 END), 0) AS wishlist_budget
      FROM movies`
    )
    .get();

  // Echte Gesamtzahl Filme in der Sammlung:
  // Einzelfilme ohne boxset_items + alle Einzelfilme innerhalb der Boxsets
  const standaloneCount =
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM movies m
         WHERE m.list_type = 'collection'
           AND NOT EXISTS (SELECT 1 FROM boxset_items bi WHERE bi.boxset_id = m.id)`
      )
      .get()?.c || 0;

  const boxsetInnerCount =
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM boxset_items bi
         JOIN movies m ON m.id = bi.boxset_id
         WHERE m.list_type = 'collection'`
      )
      .get()?.c || 0;

  res.json({
    collectionCount: summary.collection_count || 0,
    totalMoviesCount: standaloneCount + boxsetInnerCount,
    wishlistCount: summary.wishlist_count || 0,
    uhdCount: summary.uhd_count || 0,
    boxsetCount: summary.boxset_count || 0,
    watchedCount: summary.watched_count || 0,
    avgImdbRating: summary.avg_imdb_rating || null,
    totalRuntimeMinutes: summary.total_runtime_minutes || 0,
    wishlistBudget: Number((summary.wishlist_budget || 0).toFixed(2)),
  });
});

// GET /api/movies
router.get('/movies', (req, res) => {
  const { listType, search, format, sort = 'created_desc' } = req.query;
  const clauses = [];
  const params = [];

  if (listType && ALLOWED_LIST_TYPES.has(listType)) {
    clauses.push('list_type = ?');
    params.push(listType);
  }

  if (format && format !== 'all') {
    if (format === 'Boxset') {
      clauses.push("(format = 'Boxset' OR edition = 'Boxset')");
    } else {
      clauses.push('format = ?');
      params.push(String(format));
    }
  }

  const searchStr = search && String(search).trim() ? String(search).trim() : '';
  if (searchStr) {
    // Auch Wort-Teile und Varianten ohne Bindestrich/Doppelpunkt sauber matchen
    const tokens = searchStr
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 6);

    for (const token of tokens) {
      const pattern = `%${token}%`;
      clauses.push(
        `(lower(title) LIKE ? OR lower(COALESCE(original_title, '')) LIKE ? OR lower(COALESCE(director, '')) LIKE ? OR lower(COALESCE(genre, '')) LIKE ? OR lower(COALESCE(imdb_id, '')) LIKE ? OR lower(COALESCE(notes, '')) LIKE ? OR EXISTS (SELECT 1 FROM boxset_items bi WHERE bi.boxset_id = movies.id AND (lower(bi.title) LIKE ? OR lower(COALESCE(bi.imdb_id, '')) LIKE ?)))`
      );
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const orderSql = ALLOWED_SORTS[sort] || ALLOWED_SORTS.created_desc;

  const rows = db.prepare(`SELECT * FROM movies ${whereSql} ORDER BY ${orderSql}`).all(...params);
  let items = attachBoxsetItems(rows.map(toMovieResponse), searchStr);

  // Bei aktiver Suche: wenn ein Einzelfilm bereits in einem gefundenen Boxset enthalten ist,
  // nur das Boxset anzeigen statt doppelter Einzeleinträge.
  if (searchStr) {
    const matchedBoxes = items.filter(
      (m) => (m.edition === 'Boxset' || m.format === 'Boxset' || m.boxsetItems.length > 0) && m.boxsetItems.length > 0
    );
    if (matchedBoxes.length > 0) {
      const coveredImdbIds = new Set();
      const coveredTitles = new Set();
      for (const box of matchedBoxes) {
        for (const bi of box.boxsetItems) {
          if (bi.imdbId) coveredImdbIds.add(String(bi.imdbId).toLowerCase());
          if (bi.title) coveredTitles.add(bi.title.trim().toLowerCase());
        }
      }

      items = items.filter((m) => {
        const isBox = m.edition === 'Boxset' || m.format === 'Boxset' || m.boxsetItems.length > 0;
        if (isBox) return true;
        if (m.imdbId && coveredImdbIds.has(String(m.imdbId).toLowerCase())) return false;
        if (m.title && coveredTitles.has(m.title.trim().toLowerCase())) return false;
        return true;
      });
    }
  }

  res.json({ items });
});

// GET /api/movies/check-duplicate?imdbId=&title=&year=
router.get('/movies/check-duplicate', (req, res) => {
  const imdbId = cleanOptionalText(req.query.imdbId);
  const title = cleanOptionalText(req.query.title);
  const year = cleanOptionalNumber(req.query.year);

  const matches = [];

  if (imdbId) {
    const direct = db
      .prepare('SELECT id, title, year, list_type, edition FROM movies WHERE lower(imdb_id) = lower(?)')
      .all(imdbId);
    for (const r of direct) {
      matches.push({ id: r.id, title: r.title, year: r.year, listType: r.list_type, inBoxset: false });
    }

    const inBox = db
      .prepare(
        `SELECT m.id, m.title, m.year, m.list_type, bi.title AS item_title
         FROM boxset_items bi
         JOIN movies m ON m.id = bi.boxset_id
         WHERE lower(bi.imdb_id) = lower(?)`
      )
      .all(imdbId);
    for (const r of inBox) {
      matches.push({
        id: r.id,
        title: r.title,
        year: r.year,
        listType: r.list_type,
        inBoxset: true,
        itemTitle: r.item_title,
      });
    }
  }

  if (matches.length === 0 && title) {
    const norm = title.toLowerCase();
    const direct = db
      .prepare(
        `SELECT id, title, year, list_type, edition FROM movies
         WHERE lower(title) = ? ${year ? 'AND (year = ? OR year IS NULL)' : ''}`
      )
      .all(...(year ? [norm, year] : [norm]));
    for (const r of direct) {
      matches.push({ id: r.id, title: r.title, year: r.year, listType: r.list_type, inBoxset: false });
    }

    const inBox = db
      .prepare(
        `SELECT m.id, m.title, m.year, m.list_type, bi.title AS item_title
         FROM boxset_items bi
         JOIN movies m ON m.id = bi.boxset_id
         WHERE lower(bi.title) = ?`
      )
      .all(norm);
    for (const r of inBox) {
      matches.push({
        id: r.id,
        title: r.title,
        year: r.year,
        listType: r.list_type,
        inBoxset: true,
        itemTitle: r.item_title,
      });
    }
  }

  res.json({ exists: matches.length > 0, matches });
});

// GET /api/movies/:id
router.get('/movies/:id', (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Ungültige ID.' });
  const row = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
  if (!row) {
    return res.status(404).json({ error: 'Film nicht gefunden.' });
  }
  const [withItems] = attachBoxsetItems([toMovieResponse(row)]);
  res.json(withItems);
});

// POST /api/movies/:id/items  -> Film in ein Boxset hinzufügen
router.post('/movies/:id/items', (req, res) => {
  const boxsetId = parsePositiveId(req.params.id);
  if (!boxsetId) return res.status(400).json({ error: 'Ungültige Boxset-ID.' });
  const parent = db.prepare('SELECT id FROM movies WHERE id = ?').get(boxsetId);
  if (!parent) {
    return res.status(404).json({ error: 'Boxset nicht gefunden.' });
  }

  const body = req.body || {};
  const title = cleanOptionalText(body.title);
  if (!title) {
    return res.status(400).json({ error: 'Ein Filmtitel ist erforderlich.' });
  }

  const imdbId = cleanOptionalText(body.imdbId);
  const year = cleanOptionalNumber(body.year);

  // Duplikate innerhalb derselben Box verhindern (nach IMDb-ID oder Titel + Jahr)
  const existing = imdbId
    ? db
        .prepare('SELECT id FROM boxset_items WHERE boxset_id = ? AND lower(imdb_id) = lower(?) LIMIT 1')
        .get(boxsetId, imdbId)
    : db
        .prepare(
          'SELECT id FROM boxset_items WHERE boxset_id = ? AND lower(title) = lower(?) AND COALESCE(year, 0) = COALESCE(?, 0) LIMIT 1'
        )
        .get(boxsetId, title, year);

  if (existing) {
    const updatedParent = db.prepare('SELECT * FROM movies WHERE id = ?').get(boxsetId);
    const [withItems] = attachBoxsetItems([toMovieResponse(updatedParent)]);
    return res.json(withItems);
  }

  const maxRow = db
    .prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM boxset_items WHERE boxset_id = ?')
    .get(boxsetId);

  db.prepare(
    `INSERT INTO boxset_items (boxset_id, title, year, imdb_id, poster_url, sort_order)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    boxsetId,
    title,
    year,
    imdbId,
    cleanOptionalText(body.posterUrl),
    (maxRow?.max_order || 0) + 1
  );

  const updatedParent = db.prepare('SELECT * FROM movies WHERE id = ?').get(boxsetId);
  const [withItems] = attachBoxsetItems([toMovieResponse(updatedParent)]);
  res.status(201).json(withItems);
});

// POST /api/movies/:id/convert-to-boxset  -> Einzelfilm zur Filmbox erweitern (behält sich selbst als 1. Teil)
router.post('/movies/:id/convert-to-boxset', (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Ungültige ID.' });

  const movie = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
  if (!movie) {
    return res.status(404).json({ error: 'Film nicht gefunden.' });
  }

  db.exec('BEGIN');
  try {
    db.prepare("UPDATE movies SET edition = 'Boxset', updated_at = datetime('now') WHERE id = ?").run(id);
    const existingCount = db
      .prepare('SELECT COUNT(*) as c FROM boxset_items WHERE boxset_id = ?')
      .get(id)?.c || 0;

    if (existingCount === 0) {
      db.prepare(
        `INSERT INTO boxset_items (boxset_id, title, year, imdb_id, poster_url, sort_order)
         VALUES (?, ?, ?, ?, ?, 1)`
      ).run(id, movie.title, movie.year ?? null, movie.imdb_id ?? null, movie.poster_url ?? null);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
  const [withItems] = attachBoxsetItems([toMovieResponse(updated)]);
  res.json(withItems);
});

// PATCH /api/movies/:id/items/reorder  -> Reihenfolge der Filme in einer Box speichern
router.patch('/movies/:id/items/reorder', (req, res) => {
  const boxsetId = parsePositiveId(req.params.id);
  if (!boxsetId) return res.status(400).json({ error: 'Ungültige Boxset-ID.' });

  const itemIds = Array.isArray(req.body?.itemIds)
    ? req.body.itemIds.map(parsePositiveId).filter(Boolean)
    : [];
  if (itemIds.length === 0) {
    return res.status(400).json({ error: 'Keine gültigen itemIds übergeben.' });
  }

  const updateStmt = db.prepare(
    'UPDATE boxset_items SET sort_order = ? WHERE id = ? AND boxset_id = ?'
  );

  db.exec('BEGIN');
  try {
    itemIds.forEach((itemId, idx) => {
      updateStmt.run(idx + 1, itemId, boxsetId);
    });
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updatedParent = db.prepare('SELECT * FROM movies WHERE id = ?').get(boxsetId);
  if (!updatedParent) {
    return res.status(404).json({ error: 'Boxset nicht gefunden.' });
  }
  const [withItems] = attachBoxsetItems([toMovieResponse(updatedParent)]);
  res.json(withItems);
});

// DELETE /api/movies/:id/items/:itemId  -> Film aus einem Boxset entfernen
router.delete('/movies/:id/items/:itemId', (req, res) => {
  const boxsetId = parsePositiveId(req.params.id);
  const itemId = parsePositiveId(req.params.itemId);
  if (!boxsetId || !itemId) return res.status(400).json({ error: 'Ungültige ID.' });
  db.prepare('DELETE FROM boxset_items WHERE id = ? AND boxset_id = ?').run(itemId, boxsetId);
  const updatedParent = db.prepare('SELECT * FROM movies WHERE id = ?').get(boxsetId);
  if (!updatedParent) {
    return res.status(404).json({ error: 'Boxset nicht gefunden.' });
  }
  const [withItems] = attachBoxsetItems([toMovieResponse(updatedParent)]);
  res.json(withItems);
});

// POST /api/movies
router.post('/movies', (req, res) => {
  const body = req.body || {};
  const title = cleanOptionalText(body.title);
  if (!title) {
    return res.status(400).json({ error: 'Ein Titel ist erforderlich.' });
  }

  const listType = ALLOWED_LIST_TYPES.has(body.listType) ? body.listType : 'collection';
  const priority = ALLOWED_PRIORITIES.has(body.priority) ? body.priority : 'medium';

  const result = db
    .prepare(
      `INSERT INTO movies (
        title, original_title, year, imdb_id, imdb_rating, imdb_votes, runtime_minutes,
        genre, director, actors, plot, poster_url, list_type, format, edition,
        audio_format, shelf_location, priority, target_price, watched, personal_rating, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      title,
      cleanOptionalText(body.originalTitle),
      cleanOptionalNumber(body.year),
      cleanOptionalText(body.imdbId),
      cleanOptionalNumber(body.imdbRating),
      cleanOptionalText(body.imdbVotes),
      cleanOptionalNumber(body.runtimeMinutes),
      cleanOptionalText(body.genre),
      cleanOptionalText(body.director),
      cleanOptionalText(body.actors),
      cleanOptionalText(body.plot),
      cleanOptionalText(body.posterUrl),
      listType,
      cleanOptionalText(body.format) || 'Blu-ray',
      cleanOptionalText(body.edition),
      cleanOptionalText(body.audioFormat),
      cleanOptionalText(body.shelfLocation),
      priority,
      cleanOptionalNumber(body.targetPrice),
      body.watched ? 1 : 0,
      cleanOptionalNumber(body.personalRating),
      cleanOptionalText(body.notes)
    );

  const created = db.prepare('SELECT * FROM movies WHERE id = ?').get(result.lastInsertRowid);

  // Wenn beim Erstellen einer Box direkt Einzelfilme mitgegeben wurden, in einem Zug anlegen
  if (Array.isArray(body.boxsetItems) && body.boxsetItems.length > 0) {
    const insertItem = db.prepare(
      `INSERT INTO boxset_items (boxset_id, title, year, imdb_id, poster_url, sort_order)
       VALUES (?, ?, ?, ?, ?, ?)`
    );
    body.boxsetItems.forEach((item, idx) => {
      const itemTitle = cleanOptionalText(item?.title);
      if (!itemTitle) return;
      insertItem.run(
        result.lastInsertRowid,
        itemTitle,
        cleanOptionalNumber(item?.year),
        cleanOptionalText(item?.imdbId),
        cleanOptionalText(item?.posterUrl),
        idx + 1
      );
    });
  }

  const [withItems] = attachBoxsetItems([toMovieResponse(created)]);
  res.status(201).json(withItems);
});

// PATCH /api/movies/:id
router.patch('/movies/:id', (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Ungültige ID.' });
  const existing = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Film nicht gefunden.' });
  }

  const body = req.body || {};
  const fieldMap = {
    title: ['title', cleanOptionalText],
    originalTitle: ['original_title', cleanOptionalText],
    year: ['year', cleanOptionalNumber],
    imdbId: ['imdb_id', cleanOptionalText],
    imdbRating: ['imdb_rating', cleanOptionalNumber],
    imdbVotes: ['imdb_votes', cleanOptionalText],
    runtimeMinutes: ['runtime_minutes', cleanOptionalNumber],
    genre: ['genre', cleanOptionalText],
    director: ['director', cleanOptionalText],
    actors: ['actors', cleanOptionalText],
    plot: ['plot', cleanOptionalText],
    posterUrl: ['poster_url', cleanOptionalText],
    listType: ['list_type', (v) => (ALLOWED_LIST_TYPES.has(v) ? v : existing.list_type)],
    format: ['format', (v) => cleanOptionalText(v) || existing.format],
    edition: ['edition', cleanOptionalText],
    audioFormat: ['audio_format', cleanOptionalText],
    shelfLocation: ['shelf_location', cleanOptionalText],
    priority: ['priority', (v) => (ALLOWED_PRIORITIES.has(v) ? v : existing.priority)],
    targetPrice: ['target_price', cleanOptionalNumber],
    watched: ['watched', (v) => (v ? 1 : 0)],
    personalRating: ['personal_rating', cleanOptionalNumber],
    notes: ['notes', cleanOptionalText],
  };

  const sets = [];
  const params = [];

  for (const [key, [column, transform]] of Object.entries(fieldMap)) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      sets.push(`${column} = ?`);
      params.push(transform(body[key]));
    }
  }

  if (sets.length === 0) {
    return res.json(toMovieResponse(existing));
  }

  sets.push("updated_at = datetime('now')");
  params.push(id);

  db.prepare(`UPDATE movies SET ${sets.join(', ')} WHERE id = ?`).run(...params);
  const updated = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
  res.json(toMovieResponse(updated));
});

// POST /api/movies/:id/move
router.post('/movies/:id/move', (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Ungültige ID.' });
  const existing = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Film nicht gefunden.' });
  }

  const target =
    req.body?.listType && ALLOWED_LIST_TYPES.has(req.body.listType)
      ? req.body.listType
      : existing.list_type === 'wishlist'
        ? 'collection'
        : 'wishlist';

  db.prepare("UPDATE movies SET list_type = ?, updated_at = datetime('now') WHERE id = ?").run(
    target,
    id
  );
  const updated = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
  res.json(toMovieResponse(updated));
});

// POST /api/movies/:id/refresh-imdb
router.post('/movies/:id/refresh-imdb', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Film nicht gefunden.' });
    }
    if (!existing.imdb_id) {
      return res.status(400).json({ error: 'Keine IMDb-ID hinterlegt.' });
    }

    const effective = getEffectiveConfig();
    const detail = await getImdbTitle(existing.imdb_id, {
      tmdbApiKey: effective.tmdbApiKey,
      omdbApiKey: effective.omdbApiKey,
      forceRefresh: true,
    });

    db.prepare(
      `UPDATE movies SET
        imdb_rating = COALESCE(?, imdb_rating),
        imdb_votes = COALESCE(?, imdb_votes),
        runtime_minutes = COALESCE(?, runtime_minutes),
        genre = COALESCE(?, genre),
        director = COALESCE(?, director),
        actors = COALESCE(?, actors),
        plot = COALESCE(?, plot),
        poster_url = COALESCE(?, poster_url),
        year = COALESCE(?, year),
        updated_at = datetime('now')
      WHERE id = ?`
    ).run(
      detail.rating,
      detail.votes,
      detail.runtimeMinutes,
      detail.genre,
      detail.director,
      detail.actors,
      detail.plot,
      detail.poster,
      detail.year,
      id
    );

    const updated = db.prepare('SELECT * FROM movies WHERE id = ?').get(id);
    res.json({ movie: toMovieResponse(updated), source: detail.source });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/movies/:id
router.delete('/movies/:id', (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Ungültige ID.' });
  const result = db.prepare('DELETE FROM movies WHERE id = ?').run(id);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Film nicht gefunden.' });
  }
  res.status(204).end();
});

export default router;
