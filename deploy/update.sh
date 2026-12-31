#!/usr/bin/env bash
set -euo pipefail

cd /opt/bluray-dashboard

mkdir -p data/backups
STAMP=$(date +%Y-%m-%d_%H-%M-%S)
SAFE_DB="data/backups/bluray-backup-${STAMP}-pre-update.db"

echo "→ Stoppe Service sauber (damit SQLite-WAL vollständig geschlossen ist)…"
systemctl stop bluray-dashboard || true

BEFORE_COUNTS=""
if [ -f data/goldymovies.db ]; then
  echo "→ Sichere Datenbank nach ${SAFE_DB}…"
  BEFORE_COUNTS=$(node -e "import('./server/db.js').then(({ db, getDataCounts }) => { db.exec('PRAGMA wal_checkpoint(TRUNCATE);'); console.log(JSON.stringify(getDataCounts())); db.close(); })")
  echo "  Bestand vorher: ${BEFORE_COUNTS}"
  cp data/goldymovies.db "${SAFE_DB}"
  cp data/goldymovies.db data/.update-preserve.db
fi

echo "→ Stashe lokale Dateiänderungen…"
git stash push -m "pre-update-${STAMP}" || true

echo "→ Hole Updates aus Git…"
git pull --ff-only

# Produktiv-Datenbank exakt wiederherstellen & alte -wal/-shm-Reste entfernen
if [ -f data/.update-preserve.db ]; then
  rm -f data/goldymovies.db-wal data/goldymovies.db-shm
  mv data/.update-preserve.db data/goldymovies.db
fi

echo "→ Installiere Abhängigkeiten (inkl. Build-Tools)…"
npm ci --include=dev

echo "→ Baue React-Frontend…"
npm run build

echo "→ Führe non-destruktive Migrationen aus & prüfe Bestand…"
node -e "
import('./server/db.js').then(({ runMigrations, getDataCounts, verifyCountsNotReduced, db }) => {
  const before = ${BEFORE_COUNTS:-null};
  const r = runMigrations();
  const after = getDataCounts();
  console.log('  Schema v' + r.currentSchemaVersion + '/' + r.latestSchemaVersion + ' OK');
  console.log('  Bestand nachher:', JSON.stringify(after));
  if (before) {
    const check = verifyCountsNotReduced(before, after);
    if (!check.ok) {
      console.error('FEHLER: Daten-Schutz ausgelöst:', check.lost.join(', '));
      db.close();
      process.exit(1);
    }
  }
  db.close();
});
"

echo "→ Starte Service neu…"
systemctl start bluray-dashboard

echo "✓ Update abgeschlossen. Backup liegt unter ${SAFE_DB}"
systemctl --no-pager --lines=5 status bluray-dashboard
