#!/usr/bin/env bash
set -euo pipefail

cd /opt/bluray-dashboard

echo "→ Hole Updates aus Git…"
git pull --ff-only

echo "→ Installiere Abhängigkeiten…"
npm ci

echo "→ Baue React-Frontend…"
npm run build

echo "→ Starte Service neu…"
systemctl restart bluray-dashboard

echo "✓ Update abgeschlossen."
systemctl --no-pager --lines=5 status bluray-dashboard
