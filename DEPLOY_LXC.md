# Proxmox LXC Deployment & Git-Updates

Dieses Projekt ist für **minimalen Idle-Verbrauch** optimiert:
- **1 einzelner Node.js-Prozess** (REST API + fertig gebautes React-Frontend in `dist/`).
- **Keine Hintergrund-Timer / kein Polling / keine WebSockets**: Im Leerlauf **~0 % CPU** und ca. **35–60 MB RAM**.
- **Hash-Caching** für `/assets/*` (1 Jahr immutable), sodass Seitenaufrufe praktisch keine Last erzeugen.
- **Sauberes Herunterfahren** (`SIGTERM`/`SIGINT` führt automatisch `PRAGMA wal_checkpoint(TRUNCATE)` aus und schließt SQLite sauber).
- **Jellyfin**: Strikt **Read-Only (`GET`)** mit 60-Sekunden-In-Memory-Cache.

---

## 1. Empfohlener Proxmox LXC

- **Template**: Ubuntu 24.04-2 (unprivilegiert)
- **CPU**: 1 vCPU
- **RAM**: 512 MB (reicht locker; `systemd` begrenzt den Prozess auf max. 256 MB / `--max-old-space-size=128`)
- **Disk**: 4–8 GB

---

## 2. Einmalige Einrichtung im LXC

```bash
# Pakete installieren
apt update && apt install -y curl git ca-certificates

# Node.js 22 LTS installieren (nötig für integriertes node:sqlite)
curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
apt install -y nodejs

# Repository klonen
git clone -b main https://github.com/GoldyStudios/goldymovies.git /opt/bluray-dashboard
cd /opt/bluray-dashboard

# .env anlegen und ausfüllen (TMDb-Key, Jellyfin-URL & Read-Only-API-Key)
cp .env.example .env
nano .env

# Abhängigkeiten installieren & Frontend bauen
npm ci
npm run build

# systemd-Service einrichten & starten
cp deploy/bluray-dashboard.service /etc/systemd/system/
chmod +x deploy/update.sh
systemctl daemon-reload
systemctl enable --now bluray-dashboard
```

Erreichbar unter: `http://<LXC-IP>:3001`

---

## 3. Updates später per Git

Immer wenn du ein Update aus deinem Git-Repository holen willst:

```bash
/opt/bluray-dashboard/deploy/update.sh
```

*(Führt `git pull --ff-only`, `npm ci`, `npm run build` und `systemctl restart bluray-dashboard` aus. Deine `.env` bleibt unberührt, und `data/goldymovies.db` wird beim Neustart sauber per WAL-Checkpoint gesichert.)*

> **Code & Datenbank sauber getrennt (`v1.0.10+`):** `data/*.db`, `data/*.db-wal`, `data/*.db-shm` und `data/backups/` stehen in `.gitignore`. Git liefert ausschließlich Code aus — deine Produktiv-DB wird bei `git pull` **nie** überschrieben. Einmalig auf einem älteren Checkout ausführen:
> ```bash
> git rm --cached --ignore-unmatch data/goldymovies.db data/goldymovies.db-wal data/goldymovies.db-shm
> ```
> Bei jedem Start, Update und Backup-Upload prüft `ensureSchemaIntegrity()` + `runMigrations()` automatisch alle Tabellen und fehlenden Spalten und ergänzt sie non-destruktiv.
