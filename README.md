# GoldyMovies

Minimalistisches **Blu-ray Sammlungs-, Wunschlisten-, IMDb- und Jellyfin-Dashboard** auf einer Seite.
Gebaut mit **Node.js**, **Express**, **SQLite** (`node:sqlite`, lokal ohne externes Setup) und **React (Vite)**.

## Features

- **Sammlung & Wunschliste**: Übersichtliches Poster-Raster & Listenansicht, Format-Filter (`4K UHD`, `Blu-ray`, `Boxset`, `DVD`), Sortierung, Regal-Standort, Priorität, Zielpreis, Gesehen-Status und Notizen.
- **IMDb-Anbindung**: Direkte Live-Suche beim Hinzufügen von Filmen.
  - Funktioniert **sofort ohne API-Key** über den öffentlichen IMDb-Suggestion-Endpoint.
  - Optional mit kostenlosem **OMDb API-Key** (in `.env` oder direkt in den Einstellungen) für vollständige IMDb-Bewertungen, Laufzeit, Regie, Besetzung & Handlung.
- **Jellyfin-Reiter**: Suche direkt auf eurem Jellyfin-Server, ob ein Film vorhanden ist — inklusive:
  - **Dateigröße** & Container / Bitrate
  - **Speicherpfad** (wo die Datei liegt) mit Ein-Klick-Kopieren
  - **Qualität** (`4K UHD` / `1080p` / HDR / Dolby Vision / Video-Codec / Tonspuren)
  - Abgleich, ob der Film bereits in deiner Blu-ray-Sammlung oder auf der Wunschliste steht
- **Lokale SQLite-Datenbank**: Wird automatisch unter `data/goldymovies.db` angelegt.
- **REST API**:
  - `GET /api/stats`
  - `GET /api/movies?listType=collection|wishlist&search=&format=&sort=`
  - `POST /api/movies`
  - `PATCH /api/movies/:id`
  - `POST /api/movies/:id/move`
  - `POST /api/movies/:id/refresh-imdb`
  - `DELETE /api/movies/:id`
  - `GET /api/imdb/search?q=...`
  - `GET /api/imdb/title/:imdbId`
  - `GET /api/jellyfin/status`
  - `GET /api/jellyfin/search?q=...`
  - `GET / PUT /api/settings`

## Schnellstart

```bash
npm install
npm run dev
```

Danach öffnen:
- **Frontend**: `http://localhost:5173`
- **REST API**: `http://localhost:3001/api/health`

## Produktion

```bash
npm run build
npm start
```

Die API liefert dann automatisch das gebaute React-Frontend unter `http://localhost:3001` aus.

## Konfiguration (optional)

Kopiere `.env.example` zu `.env` oder trage Jellyfin-URL, Jellyfin-API-Key und optionalen OMDb-API-Key direkt über das Zahnrad-Symbol oben rechts im Dashboard ein.
