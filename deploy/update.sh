#!/usr/bin/env bash
set -euo pipefail

cd /opt/bluray-dashboard

mkdir -p data/backups
STAMP=$(date +%Y-%m-%d_%H-%M-%S)
SAFE_DB="data/backups/bluray-backup-${STAMP}-pre-update.db"

if [ -f data/goldymovies.db ]; then
  echo "→ Sichere Datenbank nach ${SAFE_DB}…"
  node -e "import('./server/db.js').then(({ db }) => { db.exec('PRAGMA wal_checkpoint(TRUNCATE);'); db.close(); })" || true
  cp data/goldymovies.db "${SAFE_DB}"
  cp data/goldymovies.db data/.update-preserve.db
fi

echo "→ Stashe lokale Dateiänderungen (z. B. db-shm/db-wal)…"
git stash push -m "pre-update-${STAMP}" || true

echo "→ Hole Updates aus Git…"
git pull --ff-only

# Lokale Produktiv-Datenbank niemals von Git überschreiben lassen
if [ -f data/.update-preserve.db ]; then
  cp data/.update-preserve.db data/goldymovies.db
  rm -f data/.update-preserve.db
fi

echo "→ Installiere Abhängigkeiten (inkl. Build-Tools)…"
npm ci --include=dev

echo "→ Baue React-Frontend…"
npm run build

echo "→ Führe non-destruktive Datenbank-Migrationen aus…"
node -e "import('./server/db.js').then(({ runMigrations, db }) => { const r = runMigrations(); console.log('Schema v' + r.currentSchemaVersion + '/' + r.latestSchemaVersion + ' OK'); db.close(); })"

echo "→ Starte Service neu…"
systemctl restart bluray-dashboard

echo "✓ Update abgeschlossen. Backup liegt unter ${SAFE_DB}"
systemctl --no-pager --lines=5 status bluray-dashboard
