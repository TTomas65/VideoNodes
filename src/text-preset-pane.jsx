import { formatDate, message, t } from './i18n';
import { useEffect, useRef, useState } from 'react';
import { EyeOff, RotateCcw, Save, Type } from 'lucide-react';
import { bundledTextPresets, listTextPresets, openTextPreset, saveTextPreset, setTextPresetHidden } from './text-presets';
import { LibraryImport } from './save-library-controls';
import { useLibraryFolder } from './save-library';

const dateOptions = { dateStyle: 'short', timeStyle: 'short' };

export function TextPresetPane({ caption, width, onLoad, children }) {
  const [kind, setKind] = useState('style');
  const [entries, setEntries] = useState(bundledTextPresets);
  const [showHidden, setShowHidden] = useState(false);
  const [name, setName] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const folder = useLibraryFolder();
  const load = useRef(onLoad);
  const mounted = useRef(false);
  load.current = onLoad;

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    setLoading(true);
    listTextPresets(controller.signal).then((data) => {
      if (!controller.signal.aborted) setEntries(data);
    }).catch((issue) => {
      if (!controller.signal.aborted) setError(issue.uiMessage ?? issue.message);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => { mounted.current = false; controller.abort(); };
  }, [revision, folder]);

  async function perform(action) {
    setBusy(true);
    setNotice('');
    setError('');
    try { await action(); }
    catch (issue) { if (mounted.current) setError(issue.uiMessage ?? issue.message); }
    finally { if (mounted.current) setBusy(false); }
  }

  const visible = entries.filter((entry) => entry.kind === kind && Boolean(entry.hidden) === showHidden);
  const hidden = entries.filter((entry) => entry.kind === kind && entry.hidden).length;
  const isCard = kind === 'card';
  const saveLabel = isCard ? t("Teljes kártya mentése") : t("Mentés szövegsablonként");
  const bundled = visible.filter((entry) => entry.source === 'bundled');
  const saved = visible.filter((entry) => entry.source !== 'bundled');

  function presetTile(entry) {
    const builtIn = entry.source === 'bundled';
    const title = builtIn ? t(entry.title) : entry.title;
    return <article className="text-preset-card" key={entry.id}>
      <button className="text-preset-preview" type="button" disabled={busy || showHidden}
        aria-label={t("{0} betöltése", title)} onClick={() => perform(async () => {
          const preset = await openTextPreset(entry);
          if (mounted.current) { load.current(preset); setNotice(message("Betöltve · {0}", title)); }
        })}>
        {entry.preview ? <img src={entry.preview} alt="" loading="lazy" width="480" height="270" /> :
          <div className="library-thumbnail" aria-hidden="true"><Type size={22} /> <span>{entry.data?.caption?.text}</span></div>}
        <strong title={title}>{title}</strong>
        {!builtIn && <small>{formatDate(entry.at, dateOptions)}</small>}
      </button>
      {!builtIn && <button className="button text-preset-visibility" type="button" disabled={busy}
        aria-label={t(showHidden ? '{0} visszahelyezése' : '{0} levétele', title)} onClick={() => perform(async () => {
          const hidden = !showHidden;
          await setTextPresetHidden(entry, hidden);
          if (mounted.current) setEntries((current) => current.map((item) => item.id === entry.id ? { ...item, hidden } : item));
        })}>
        {showHidden ? <RotateCcw size={13} /> : <EyeOff size={13} />} {showHidden ? t("Visszahelyezés") : t("Levétel")}
      </button>}
    </article>;
  }

  return <div className="text-preset-pane">
    <div className="text-preset-switch" role="group" aria-label={t("Sablon típusa")}>
      {[['style', t("Szövegsablonok")], ['card', t("Teljes kártyamentések")]].map(([type, label]) =>
        <button type="button" key={type} className="button" aria-pressed={kind === type} disabled={busy} onClick={() => {
          setKind(type);
          setShowHidden(false);
          setName(null);
          setNotice('');
        }}>{label}</button>)}
    </div>
    <div className="text-preset-tools">
      <button type="button" className="button" disabled={busy || loading} onClick={() => {
        setShowHidden(false);
        setName(caption.text.split('\n').find((line) => line.trim())?.trim().slice(0, 64) ?? '');
      }}><Save size={14} /> {saveLabel}</button>
      {(hidden > 0 || showHidden) && <button type="button" className="button" disabled={busy} aria-pressed={showHidden}
        onClick={() => { setShowHidden(!showHidden); setName(null); setNotice(''); }}>
        <EyeOff size={14} /> {t("Levett sablonok")} ({hidden})
      </button>}
    </div>
    {name !== null && <form className="text-preset-save" onSubmit={(event) => {
      event.preventDefault();
      if (!name.trim() || busy) return;
      perform(async () => {
        const entry = await saveTextPreset(name, kind, caption, width);
        if (!mounted.current) return;
        setEntries((current) => [entry, ...current.filter(({ id }) => id !== entry.id)]);
        setName(null);
        setNotice(entry.destination === 'folder' ? 'A sablon a kijelölt mappába került.' : 'A sablon letöltése elindult.');
      });
    }}>
      <label className="field">{t("Sablon neve")}<input autoFocus type="text" maxLength={64} value={name} required disabled={busy}
        onChange={(event) => setName(event.target.value)} /></label>
      <div>
        <button type="button" className="button" disabled={busy} onClick={() => setName(null)}>{t("Mégse")}</button>
        <button type="submit" className="button primary" disabled={busy || !name.trim()}>{t("Sablon mentése")}</button>
      </div>
    </form>}
    {error && <p className="text-preset-error" role="alert">{t(error)}</p>}
    {notice && <p className="text-preset-status" role="status">{t(notice)}</p>}
    {!showHidden && (!isCard || bundled.length > 0) && <section className="text-preset-list">
      <h3>{t("Beépített sablonok")}</h3>
      {bundled.length > 0 && <div className="text-preset-grid">{bundled.map(presetTile)}</div>}
      {!isCard && children}
    </section>}
    <section className="text-preset-list" aria-busy={loading || busy}>
      <h3>{showHidden ? t("Levett sablonok") : isCard ? t("Mentett kártyák") : t("Saját szövegsablonok")}</h3>
      {!showHidden && <LibraryImport kinds={[isCard ? 'text-card' : 'text-style']} onRefresh={() => setRevision((value) => value + 1)} />}
      {loading && <p className="text-preset-status">{t("Sablonok betöltése…")}</p>}
      {!loading && !error && saved.length === 0 &&
        <p className="text-preset-status">{showHidden ? t("Nincs levett sablon.") : t("Itt jelennek meg a saját mentéseid.")}</p>}
      <div className="text-preset-grid">{saved.map(presetTile)}</div>
    </section>
  </div>;
}
