import { db, getEffectiveConfig } from '../db.js';
import { searchImdb, getImdbTitle } from '../services/imdbService.js';

const ITEMS = [
  { title: 'Interstellar', search: 'Interstellar', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Tomb Raider', search: 'Tomb Raider 2018', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Mission: Impossible – Dead Reckoning', search: 'Mission Impossible Dead Reckoning', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Gladiator 2', search: 'Gladiator II', format: '4K UHD', edition: 'Steelbook', notes: '' },
  { title: 'Der Hobbit: Die Schlacht der Fünf Heere', search: 'Der Hobbit Die Schlacht der Fünf Heere', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Der Hobbit: Eine unerwartete Reise', search: 'Der Hobbit Eine unerwartete Reise', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Der Hobbit: Smaugs Einöde', search: 'Der Hobbit Smaugs Einöde', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Der Herr der Ringe: Die Gefährten', search: 'Der Herr der Ringe Die Gefährten', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Der Herr der Ringe: Die zwei Türme', search: 'Der Herr der Ringe Die zwei Türme', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Der Herr der Ringe: Die Rückkehr des Königs', search: 'Der Herr der Ringe Die Rückkehr des Königs', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'The Bikeriders', search: 'The Bikeriders', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Das Dschungelbuch', search: 'The Jungle Book 2016', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Bohemian Rhapsody', search: 'Bohemian Rhapsody', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Maleficent: Mächte der Finsternis', search: 'Maleficent Mächte der Finsternis', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Top Gun', search: 'Top Gun 1986', format: '4K UHD', edition: 'Standard', notes: 'Teil der 2-Filme Collection' },
  { title: 'Top Gun: Maverick', search: 'Top Gun Maverick', format: '4K UHD', edition: 'Standard', notes: 'Teil der 2-Filme Collection' },
  { title: 'The Surfer', search: 'The Surfer 2024', format: 'Blu-ray', edition: 'Standard', notes: '' },
  { title: 'Jumanji: Trilogy', search: 'Jumanji Willkommen im Dschungel', format: 'Boxset', edition: 'Boxset', notes: 'Ultra HD Blu-ray Trilogy' },
  { title: 'Zurück in die Zukunft', search: 'Zurück in die Zukunft 1985', format: '4K UHD', edition: 'Boxset', notes: 'Ultra HD + Blu-ray · Teil der 3-Film-Edition' },
  { title: 'Zurück in die Zukunft II', search: 'Zurück in die Zukunft II', format: '4K UHD', edition: 'Boxset', notes: 'Ultra HD + Blu-ray · Teil der 3-Film-Edition' },
  { title: 'Zurück in die Zukunft III', search: 'Zurück in die Zukunft III', format: '4K UHD', edition: 'Boxset', notes: 'Ultra HD + Blu-ray · Teil der 3-Film-Edition' },
  { title: 'Fluch der Karibik', search: 'Fluch der Karibik 2003', format: '4K UHD', edition: 'Boxset', notes: 'Teil der 5-Movie Collection' },
  { title: 'Pirates of the Caribbean – Fluch der Karibik 2', search: 'Fluch der Karibik 2', format: '4K UHD', edition: 'Boxset', notes: "Dead Man's Chest" },
  { title: 'Pirates of the Caribbean – Am Ende der Welt', search: 'Pirates of the Caribbean Am Ende der Welt', format: '4K UHD', edition: 'Boxset', notes: "At World's End" },
  { title: 'Pirates of the Caribbean – Fremde Gezeiten', search: 'Pirates of the Caribbean Fremde Gezeiten', format: '4K UHD', edition: 'Boxset', notes: 'On Stranger Tides' },
  { title: 'Pirates of the Caribbean: Salazars Rache', search: 'Pirates of the Caribbean Salazars Rache', format: '4K UHD', edition: 'Boxset', notes: 'Teil der 5-Movie Collection' },
  { title: 'Jurassic World', search: 'Jurassic World 2015', format: 'Blu-ray', edition: 'Boxset', notes: 'Teil der Jurassic World Trilogy' },
  { title: 'Jurassic World: Das gefallene Königreich', search: 'Jurassic World Das gefallene Königreich', format: 'Blu-ray', edition: 'Boxset', notes: 'Teil der Jurassic World Trilogy' },
  { title: 'Jurassic World: Ein neues Zeitalter', search: 'Jurassic World Ein neues Zeitalter', format: 'Blu-ray', edition: 'Boxset', notes: 'Teil der Jurassic World Trilogy' },
  { title: 'Maleficent – Die dunkle Fee', search: 'Maleficent Die dunkle Fee 2014', format: '4K UHD', edition: 'Standard', notes: '' },
  { title: 'Inferno', search: 'Inferno 2016', format: '4K UHD', edition: 'Boxset', notes: 'Teil der 3-Film-Edition' },
  { title: 'The Da Vinci Code – Sakrileg', search: 'The Da Vinci Code Sakrileg', format: '4K UHD', edition: 'Boxset', notes: 'Teil der 3-Film-Edition' },
  { title: 'Illuminati', search: 'Illuminati 2009', format: '4K UHD', edition: 'Boxset', notes: 'Teil der 3-Film-Edition' },
  { title: 'Harry Potter – 11 Filme Collection', search: 'Harry Potter und der Stein der Weisen', format: 'Boxset', edition: 'Boxset', notes: 'Ultra HD Blu-ray · Teil der 11 Filme Collection' },
  { title: 'Die Tribute von Panem – The Ballad of Songbirds & Snakes', search: 'Tribute von Panem Ballad of Songbirds and Snakes', format: '4K UHD', edition: 'Standard', notes: 'Erster Teil vor der Trilogy' },
  { title: 'Indiana Jones 1–4', search: 'Jäger des verlorenen Schatzes', format: 'Boxset', edition: 'Boxset', notes: 'Ultra HD Blu-ray Box' },
];

async function run() {
  const effective = getEffectiveConfig();
  if (!effective.tmdbApiKey) {
    console.warn('Hinweis: Kein TMDB_API_KEY gefunden, importiere ohne Anreicherung.');
  }

  db.exec("DELETE FROM movies WHERE list_type = 'collection';");
  // Remove demo wishlist items so only real imported collection remains (sheet 2 was empty)
  db.exec("DELETE FROM movies WHERE list_type = 'wishlist';");

  const insert = db.prepare(`
    INSERT INTO movies (
      title, original_title, year, imdb_id, imdb_rating, imdb_votes, runtime_minutes,
      genre, director, actors, plot, poster_url, list_type, format, edition,
      watched, notes
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'collection', ?, ?, 0, ?
    )
  `);

  let enriched = 0;

  for (const item of ITEMS) {
    let detail = null;
    if (effective.tmdbApiKey) {
      try {
        const res = await searchImdb(item.search, { tmdbApiKey: effective.tmdbApiKey });
        const hit = res.results?.[0];
        if (hit) {
          detail = await getImdbTitle(hit.lookupId || hit.imdbId, { tmdbApiKey: effective.tmdbApiKey });
          enriched += 1;
        }
      } catch (err) {
        console.warn(`TMDb Fehler für "${item.title}":`, err.message);
      }
    }

    insert.run(
      item.title,
      detail?.originalTitle || null,
      detail?.year || null,
      detail?.imdbId || null,
      detail?.rating || null,
      detail?.votes || null,
      detail?.runtimeMinutes || null,
      detail?.genre || null,
      detail?.director || null,
      detail?.actors || null,
      detail?.plot || null,
      detail?.poster || null,
      item.format,
      item.edition,
      item.notes || null
    );
  }

  console.log(`Import abgeschlossen: ${ITEMS.length} Filme importiert, ${enriched} mit TMDb/IMDb angereichert.`);
}

run();
