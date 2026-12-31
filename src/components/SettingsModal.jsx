import React, { useEffect, useState } from 'react';
import { X, CheckCircle2, AlertCircle, Loader2, ShieldCheck, Send } from 'lucide-react';
import { api } from '../api.js';

export function SettingsModal({ onClose, onSaved }) {
  const [jellyfinUrl, setJellyfinUrl] = useState('');
  const [jellyfinApiKey, setJellyfinApiKey] = useState('');
  const [tmdbApiKey, setTmdbApiKey] = useState('');
  const [omdbApiKey, setOmdbApiKey] = useState('');
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState('');
  const [panelUrl, setPanelUrl] = useState('');
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testingDiscord, setTestingDiscord] = useState(false);
  const [discordMsg, setDiscordMsg] = useState(null);

  useEffect(() => {
    api.getSettings().then((data) => {
      setMeta(data);
      setJellyfinUrl(data.jellyfinUrl || '');
      setPanelUrl(data.panelUrl || '');
    });
    api.getJellyfinStatus().then(setStatus).catch(() => {});
  }, []);

  const handleTestDiscord = async () => {
    setTestingDiscord(true);
    setDiscordMsg(null);
    try {
      await api.testDiscordWebhook({
        discordWebhookUrl,
        panelUrl: panelUrl || window.location.origin,
      });
      setDiscordMsg({ ok: true, text: 'Testnachricht an Discord gesendet!' });
    } catch (err) {
      setDiscordMsg({ ok: false, text: err.message || 'Discord-Test fehlgeschlagen.' });
    } finally {
      setTestingDiscord(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.saveSettings({
        jellyfinUrl,
        jellyfinApiKey,
        tmdbApiKey,
        omdbApiKey,
        discordWebhookUrl,
        panelUrl,
      });
      setMeta(res);
      setStatus(res.jellyfinStatus);
      setJellyfinApiKey('');
      setTmdbApiKey('');
      setOmdbApiKey('');
      setDiscordWebhookUrl('');
      onSaved?.(res.jellyfinStatus);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 className="modal-title">Einstellungen</h2>
          <button className="btn btn-ghost" onClick={onClose} aria-label="Schließen" type="button">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 14 }}>Jellyfin Server</strong>
                <span className="badge badge-dark" style={{ fontSize: 10.5 }}>
                  <ShieldCheck size={11} color="#34d399" /> Nur Lesen (GET)
                </span>
              </div>
              {status ? (
                <span
                  className={`badge ${
                    status.authenticated ? 'badge-green' : 'badge-amber'
                  }`}
                >
                  {status.authenticated ? (
                    <>
                      <CheckCircle2 size={11} /> Verbunden ({status.movieCount ?? 0} Filme)
                    </>
                  ) : (
                    <>
                      <AlertCircle size={11} /> {status.message}
                    </>
                  )}
                </span>
              ) : null}
            </div>

            <div className="field">
              <label className="label">Server-URL</label>
              <input
                className="input"
                value={jellyfinUrl}
                onChange={(e) => setJellyfinUrl(e.target.value)}
                placeholder="http://192.168.1.50:8096"
              />
            </div>

            <div className="field">
              <label className="label">
                API-Key{' '}
                {meta?.hasJellyfinApiKey ? (
                  <span style={{ color: 'var(--green)' }}>
                    (gespeichert: {meta.jellyfinApiKeyMasked})
                  </span>
                ) : null}
              </label>
              <input
                className="input"
                type="password"
                value={jellyfinApiKey}
                onChange={(e) => setJellyfinApiKey(e.target.value)}
                placeholder={meta?.hasJellyfinApiKey ? 'Leer lassen zum Beibehalten' : 'Jellyfin API-Key'}
              />
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <strong style={{ fontSize: 14 }}>TMDb & IMDb Metadaten</strong>
            <div className="field">
              <label className="label">
                TMDb API-Key{' '}
                {meta?.hasTmdbApiKey ? (
                  <span style={{ color: 'var(--green)' }}>
                    (aktiv: {meta.tmdbApiKeyMasked})
                  </span>
                ) : null}
              </label>
              <input
                className="input"
                type="password"
                value={tmdbApiKey}
                onChange={(e) => setTmdbApiKey(e.target.value)}
                placeholder={meta?.hasTmdbApiKey ? 'Leer lassen zum Beibehalten' : 'TMDb API-Key'}
              />
            </div>
            <div className="field">
              <label className="label">
                OMDb API-Key (optional){' '}
                {meta?.hasOmdbApiKey ? (
                  <span style={{ color: 'var(--green)' }}>
                    (aktiv: {meta.omdbApiKeyMasked})
                  </span>
                ) : null}
              </label>
              <input
                className="input"
                type="password"
                value={omdbApiKey}
                onChange={(e) => setOmdbApiKey(e.target.value)}
                placeholder={meta?.hasOmdbApiKey ? 'Leer lassen zum Beibehalten' : 'Optionaler OMDb-Key'}
              />
            </div>
            <div className="hint-box">
              Mit TMDb werden automatisch <strong>deutsche Titel, Handlungen, Poster, Laufzeit, Regie, Besetzung & die IMDb-Verknüpfung</strong> geladen.
            </div>
          </div>

          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 14 }}>Discord Backup-Webhook (optional)</strong>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleTestDiscord}
                disabled={testingDiscord || (!discordWebhookUrl.trim() && !meta?.hasDiscordWebhook)}
              >
                {testingDiscord ? <Loader2 size={12} className="spin" /> : <Send size={12} />}
                Test
              </button>
            </div>
            <div className="field">
              <label className="label">
                Webhook-URL{' '}
                {meta?.hasDiscordWebhook ? (
                  <span style={{ color: 'var(--green)' }}>
                    (aktiv: {meta.discordWebhookMasked})
                  </span>
                ) : null}
              </label>
              <input
                className="input"
                type="password"
                value={discordWebhookUrl}
                onChange={(e) => setDiscordWebhookUrl(e.target.value)}
                placeholder={meta?.hasDiscordWebhook ? 'Leer lassen zum Beibehalten' : 'https://discord.com/api/webhooks/...'}
              />
            </div>
            <div className="field">
              <label className="label">Panel-URL (wird in Discord verlinkt)</label>
              <input
                className="input"
                value={panelUrl}
                onChange={(e) => setPanelUrl(e.target.value)}
                placeholder={window.location.origin}
              />
            </div>
            {discordMsg ? (
              <div
                className="hint-box"
                style={{
                  borderColor: discordMsg.ok ? 'rgba(52,211,153,0.4)' : 'rgba(251,113,133,0.4)',
                  color: discordMsg.ok ? 'var(--green)' : 'var(--rose)',
                }}
              >
                {discordMsg.text}
              </div>
            ) : null}
            <div className="hint-box">
              Sendet vor jedem Update automatisch eine Kopie von <code>goldymovies.db</code> + Link zum Panel an Discord.
            </div>
          </div>

          <div className="form-footer" style={{ marginTop: 4 }}>
            <button className="btn btn-secondary" type="button" onClick={onClose}>
              Schließen
            </button>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 size={14} className="spin" /> Prüfe & speichere…
                </>
              ) : (
                'Speichern & testen'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
