import fs from 'node:fs';
import path from 'node:path';

export async function sendBackupToDiscord(filePath, { webhookUrl, reason = 'backup', version = '', movieCount = null } = {}) {
  const url = String(webhookUrl || '').trim();
  if (!url) {
    return { sent: false, skipped: true, message: 'Kein Discord-Webhook konfiguriert.' };
  }
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error('Backup-Datei nicht gefunden.');
  }

  const fileBuffer = fs.readFileSync(filePath);
  const filename = path.basename(filePath);
  const sizeKb = Math.max(1, Math.round(fileBuffer.byteLength / 1024));

  const lines = [
    `**SQLite Backup** (${reason})`,
    version ? `Version: \`v${version}\`` : null,
    movieCount !== null ? `Filme/Boxen: **${movieCount}**` : null,
    `Datei: \`${filename}\` (${sizeKb} KB)`,
  ].filter(Boolean);

  const form = new FormData();
  form.append('content', lines.join('\n'));
  form.append('files[0]', new Blob([fileBuffer], { type: 'application/octet-stream' }), filename);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      body: form,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Discord HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
    }
    return { sent: true, filename, sizeKb };
  } finally {
    clearTimeout(timer);
  }
}
