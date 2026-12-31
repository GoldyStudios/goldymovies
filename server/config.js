import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

export const config = {
  port: Number(process.env.PORT) || 3001,
  dbPath: process.env.DB_PATH
    ? path.resolve(rootDir, process.env.DB_PATH)
    : path.join(rootDir, 'data', 'goldymovies.db'),
  tmdbApiKey: (process.env.TMDB_API_KEY || '').trim(),
  omdbApiKey: (process.env.OMDB_API_KEY || '').trim(),
  jellyfinUrl: (process.env.JELLYFIN_URL || '').trim().replace(/\/+$/, ''),
  jellyfinApiKey: (process.env.JELLYFIN_API_KEY || '').trim(),
  discordWebhookUrl: (process.env.DISCORD_WEBHOOK_URL || '').trim(),
  panelUrl: (process.env.PANEL_URL || '').trim().replace(/\/+$/, ''),
  clientDistDir: path.join(rootDir, 'dist'),
};
