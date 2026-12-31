import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  X,
  Download,
  Upload,
  RotateCcw,
  Plus,
  RefreshCw,
  ArrowUpCircle,
  ShieldCheck,
  Database,
  Loader2,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../api.js';

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SystemModal({ versionInfo, onClose, onDataChanged, onNotify }) {
  const [backups, setBackups] = useState([]);
  const [migrations, setMigrations] = useState(versionInfo?.migrations || null);
  const [version, setVersion] = useState(versionInfo || null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [checkedAt, setCheckedAt] = useState(null);
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [bk, ver] = await Promise.all([
        api.getBackups(),
        api.getSystemVersion(false).catch(() => null),
      ]);
      setBackups(bk.backups || []);
      if (bk.migrations) setMigrations(bk.migrations);
      if (ver) setVersion(ver);
    } catch (err) {
      setError(err.message || 'Status konnte nicht geladen werden.');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCheckUpdate = async () => {
    setBusy('check');
    setError('');
    setStatusMsg('');
    try {
      const ver = await api.getSystemVersion(true);
      setVersion(ver);
      setCheckedAt(new Date());
      if (ver.updateAvailable) {
        setStatusMsg(`Update verfügbar: v${ver.latestVersion} (installiert: v${ver.currentVersion}).`);
        onNotify?.(`Update v${ver.latestVersion} verfügbar`);
      } else if (!ver.latestVersion) {
        setError('GitHub konnte gerade nicht erreicht werden. Bitte später erneut prüfen.');
      } else {
        setStatusMsg(`Alles aktuell — auf GitHub liegt v${ver.latestVersion}.`);
        onNotify?.('Alles aktuell');
      }
    } catch (err) {
      setError(err.message || 'Versionsprüfung fehlgeschlagen.');
    } finally {
      setBusy('');
    }
  };

  const handleUploadBackup = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !window.confirm(
        `Backup „${file.name}“ importieren?\nDer aktuelle Stand wird vorher automatisch gesichert und fehlende Spalten/Tabellen werden non-destruktiv ergänzt.`
      )
    ) {
      return;
    }
    setBusy('upload');
    setError('');
    setStatusMsg('');
    try {
      const res = await api.uploadBackup(file);
      setBackups(res.backups || []);
      setMigrations(res.migrations || null);
      const added = res.addedColumns?.length || 0;
      setStatusMsg(
        `Backup importiert (${res.counts?.collection ?? 0} Sammlung, ${res.counts?.wishlist ?? 0} Wunschliste)${
          added > 0 ? ` · ${added} fehlende Spalte(n) automatisch ergänzt` : ''
        }.`
      );
      onNotify?.('Backup importiert & geprüft');
      onDataChanged?.();
    } catch (err) {
      setError(err.message || 'Backup-Import fehlgeschlagen.');
    } finally {
      setBusy('');
    }
  };

  const handleSendDiscord = async () => {
    setBusy('discord');
    setError('');
    setStatusMsg('');
    try {
      const res = await api.sendDiscordBackup(window.location.origin);
      setBackups(res.backups || []);
      setStatusMsg(`Backup an Discord gesendet (${res.backup.filename}).`);
      onNotify?.('Backup an Discord gesendet');
    } catch (err) {
      setError(err.message || 'Discord-Versand fehlgeschlagen.');
    } finally {
      setBusy('');
    }
  };

  const handleCreateBackup = async () => {
    setBusy('backup');
    setError('');
    setStatusMsg('');
    try {
      const res = await api.createBackup();
      setBackups(res.backups || []);
      setStatusMsg(`Backup erstellt: ${res.backup.filename}`);
      onNotify?.('Backup erstellt');
    } catch (err) {
      setError(err.message || 'Backup fehlgeschlagen.');
    } finally {
      setBusy('');
    }
  };

  const handleRestore = async (filename) => {
    if (
      !window.confirm(
        `Backup „${filename}“ wiederherstellen?\nDer aktuelle Stand wird vorher automatisch gesichert.`
      )
    ) {
      return;
    }
    setBusy(`restore:${filename}`);
    setError('');
    setStatusMsg('');
    try {
      const res = await api.restoreBackup(filename);
      setBackups(res.backups || []);
      setMigrations(res.migrations || null);
      setStatusMsg('Backup sauber wiederhergestellt & migriert.');
      onNotify?.('Backup wiederhergestellt');
      onDataChanged?.();
    } catch (err) {
      setError(err.message || 'Wiederherstellung fehlgeschlagen.');
    } finally {
      setBusy('');
    }
  };

  const handleMigrate = async () => {
    setBusy('migrate');
    setError('');
    setStatusMsg('');
    try {
      const res = await api.runMigrations();
      setBackups(res.backups || []);
      setMigrations(res.migrations || null);
      const count = res.newlyApplied?.length || 0;
      setStatusMsg(
        count > 0
          ? `${count} neue Migration(en) ohne Datenverlust ausgeführt.`
          : 'Datenbank-Schema ist bereits aktuell.'
      );
      onNotify?.('Migration geprüft');
    } catch (err) {
      setError(err.message || 'Migration fehlgeschlagen.');
    } finally {
      setBusy('');
    }
  };

  const handleUpdate = async () => {
    if (
      !window.confirm(
        'Update aus Git installieren?\nEs wird zuerst ein automatisches Backup in data/backups/ erstellt und deine Datenbank bleibt vollständig erhalten.'
      )
    ) {
      return;
    }
    setBusy('update');
    setError('');
    setStatusMsg('');
    try {
      const res = await api.runUpdate();
      setMigrations(res.migrations || null);
      setStatusMsg(res.message || 'Update installiert.');
      onNotify?.('Update installiert – Neustart…');
      if (res.restarting) {
        setTimeout(() => window.location.reload(), 4500);
        return;
      }
      await load();
      onDataChanged?.();
    } catch (err) {
      setError(err.message || 'Update fehlgeschlagen.');
    } finally {
      setBusy('');
    }
  };

  const pendingCount = migrations?.pending?.length || 0;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 620 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Database size={18} color="var(--gold)" />
            <h2 className="modal-title">Backup, Migration & Update</h2>
          </div>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Schließen" type="button">
            <X size={18} />
          </button>
        </div>

        {error ? (
          <div className="hint-box" style={{ borderColor: 'rgba(251,113,133,0.4)', color: 'var(--rose)', marginBottom: 14 }}>
            {error}
          </div>
        ) : null}

        {statusMsg ? (
          <div className="hint-box" style={{ borderColor: 'rgba(52,211,153,0.35)', color: 'var(--green)', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={15} /> {statusMsg}
          </div>
        ) : null}

        {/* Version & Update */}
        <div className="detail-section" style={{ borderTop: 'none', paddingTop: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div className="detail-item-label">Version & Update</div>
              <div style={{ fontSize: 14, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>v{version?.currentVersion || '1.0.0'}</span>
                {version?.updateAvailable ? (
                  <span className="badge badge-gold">
                    <ArrowUpCircle size={11} /> v{version.latestVersion} verfügbar
                  </span>
                ) : (
                  <span className="badge badge-green">Aktuell</span>
                )}
              </div>
              {checkedAt ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                  Zuletzt geprüft: {checkedAt.toLocaleTimeString('de-DE')} Uhr
                  {version?.latestVersion ? ` · GitHub: v${version.latestVersion}` : ''}
                </div>
              ) : null}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleCheckUpdate}
                disabled={Boolean(busy)}
              >
                <RefreshCw size={13} className={busy === 'check' ? 'spin' : ''} />
                {busy === 'check' ? 'Prüft…' : 'Prüfen'}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleUpdate}
                disabled={Boolean(busy) || !version?.isGitRepo}
                title={
                  version?.isGitRepo
                    ? 'Sichert die DB, führt git pull + build + Migration aus'
                    : 'Auf dem LXC nach git clone direkt ausführbar'
                }
              >
                {busy === 'update' ? (
                  <Loader2 size={13} className="spin" />
                ) : (
                  <ArrowUpCircle size={13} />
                )}
                Update installieren
              </button>
            </div>
          </div>

          {!version?.isGitRepo ? (
            <div className="hint-box" style={{ marginTop: 10 }}>
              Lokal ohne <code>.git</code>. Auf dem Ubuntu-LXC läuft das Update geschützt über{' '}
              <code>/opt/bluray-dashboard/deploy/update.sh</code> oder direkt per Button hier.
            </div>
          ) : null}
        </div>

        {/* Non-destructive Migrations */}
        <div className="detail-section" style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div className="detail-item-label" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <ShieldCheck size={12} color="#34d399" /> Datenbank-Migration (non-destruktiv)
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
                Schema v{migrations?.currentSchemaVersion ?? 0}/{migrations?.latestSchemaVersion ?? 0} ·{' '}
                {migrations?.movieCount ?? 0} Filme · {migrations?.boxsetItemCount ?? 0} Boxset-Einträge
                {pendingCount > 0 ? ` · ${pendingCount} offen` : ''}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleMigrate}
              disabled={Boolean(busy)}
            >
              {busy === 'migrate' ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
              Migration ausführen
            </button>
          </div>
        </div>

        {/* Backups */}
        <div className="detail-section" style={{ marginTop: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
            <div>
              <div className="detail-item-label">Backups (git-geschützt in data/backups/)</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                Werden bei <code>git pull</code> niemals überschrieben. Die letzten <strong>10 Backups</strong> werden automatisch behalten.
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".db"
                style={{ display: 'none' }}
                onChange={handleUploadBackup}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm btn-icon"
                onClick={() => fileInputRef.current?.click()}
                disabled={Boolean(busy)}
                title="Backup (.db) hochladen, Schema prüfen & importieren"
              >
                {busy === 'upload' ? <Loader2 size={13} className="spin" /> : <Upload size={13} />}
              </button>
              <a href="/api/system/export/csv" download className="btn btn-secondary btn-sm" title="CSV exportieren">
                <Download size={13} /> CSV
              </a>
              <a href="/api/system/backup" download className="btn btn-secondary btn-sm" title="Aktuelle DB herunterladen">
                <Download size={13} /> DB
              </a>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleSendDiscord}
                disabled={Boolean(busy)}
                title="Backup jetzt an Discord-Webhook senden"
              >
                {busy === 'discord' ? <Loader2 size={13} className="spin" /> : <ArrowUpCircle size={13} />}
                Discord
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm btn-icon"
                onClick={handleCreateBackup}
                disabled={Boolean(busy)}
                title="Backup erstellen"
              >
                {busy === 'backup' ? <Loader2 size={13} className="spin" /> : <Plus size={13} />}
              </button>
            </div>
          </div>

          {backups.length === 0 ? (
            <div className="hint-box">Noch keine gespeicherten Backups in <code>data/backups/</code>.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
              {backups.map((b) => (
                <div
                  key={b.filename}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: '8px 11px',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid var(--border)',
                    borderRadius: 9,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {b.filename}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {formatDate(b.createdAt)} · {formatBytes(b.sizeBytes)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <a
                      href={`/api/system/backups/${encodeURIComponent(b.filename)}/download`}
                      download
                      className="btn btn-secondary btn-sm"
                      title="Herunterladen"
                    >
                      <Download size={12} />
                    </a>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleRestore(b.filename)}
                      disabled={Boolean(busy)}
                      title="Wiederherstellen (erstellt vorher Sicherung)"
                    >
                      {busy === `restore:${b.filename}` ? (
                        <Loader2 size={12} className="spin" />
                      ) : (
                        <RotateCcw size={12} />
                      )}
                      Restore
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
