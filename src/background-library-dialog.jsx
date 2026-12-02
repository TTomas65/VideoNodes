import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FolderOpen, Image, PackagePlus, Save, X } from 'lucide-react';
import { backgroundEntryMode, captureBackgroundSettings, previewBackgroundExtension } from './background-library';
import { activeBackgroundExtension, backgroundModes } from './background-extension';
import { formatDate, t } from './i18n';
import { Preview } from './preview';
import { LibraryImport } from './save-library-controls';
import { listBundledLibraryFiles, listLibraryFiles, makeLibraryDocument, requestSaveFolder, saveLibraryDocument, useLibraryFolder } from './save-library';

const extensions = ['background-extension'];
const libraryKinds = ['background', ...extensions];
const dateOptions = { dateStyle: 'short', timeStyle: 'short' };

export function BackgroundLibraryDialog({ background, settings, operation, capturePreview, onApply, onClose }) {
  const saving = operation === 'save';
  const extensionsOnly = operation === 'extensions';
  const kinds = extensionsOnly ? extensions : libraryKinds;
  const folder = useLibraryFolder();
  const dialog = useRef(null);
  const heading = useId();
  const [revision, setRevision] = useState(0);
  const [entries, setEntries] = useState(() => saving ? [] : listBundledLibraryFiles(kinds));
  const [loading, setLoading] = useState(!saving);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [feedback, setFeedback] = useState(null);
  const chosenMode = background.mode;
  const title = saving ? 'Háttérbeállítás mentése' : extensionsOnly ? 'Háttér · Kártyasablonok' : 'Mentések betöltése';

  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => {
    if (saving) return;
    let active = true;
    setLoading(true);
    listLibraryFiles(kinds).then((files) => {
      if (!active) return;
      setEntries(files);
      setLoading(false);
    });
    return () => { active = false; };
  }, [saving, kinds, folder, revision]);

  const visible = entries.filter((entry) => !entry.hidden && (extensionsOnly || backgroundEntryMode(entry) === chosenMode));
  const saved = visible.filter((entry) => entry.kind === 'background' && entry.source !== 'bundled');
  const addons = visible.filter((entry) => entry.kind === 'background-extension');

  async function save(event) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const target = await requestSaveFolder();
      const file = makeLibraryDocument('background', name.trim(), { settings: captureBackgroundSettings(background) }, capturePreview?.());
      const destination = await saveLibraryDocument(file, target);
      if (dialog.current?.open) {
        setName('');
        setFeedback({ text: destination === 'folder' ? 'A sablon a kijelölt mappába került.' : 'A sablon letöltése elindult.' });
      }
    } catch (issue) {
      setFeedback({ error: true, text: issue.uiMessage ?? 'A sablon mentése sikertelen.' });
    } finally {
      setBusy(false);
    }
  }

  function apply(entry) {
    try {
      onApply(entry);
      dialog.current.close();
    } catch (issue) {
      setFeedback({ error: true, text: issue.uiMessage ?? issue.message });
    }
  }

  function tile(entry) {
    return <BackgroundTile key={`${entry.kind}:${entry.id}`} entry={entry} image={background.image} settings={settings} onApply={apply} />;
  }

  return createPortal(<dialog ref={dialog} className="backup-dialog library-dialog background-library-dialog" aria-labelledby={heading}
    onClose={onClose} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
    <header>
      {saving ? <Save size={19} /> : <FolderOpen size={19} />}<h2 id={heading}>{t(title)}</h2>
      <button type="button" className="icon-button" disabled={busy} aria-label={t('Sablonválasztó bezárása')}
        onClick={() => dialog.current.close()}><X size={18} /></button>
    </header>
    <div className="library-dialog-body">
      {!extensionsOnly && <p className="background-library-mode">
        {t(backgroundModes[chosenMode])}{saving && activeBackgroundExtension(background) && ` · ${t(activeBackgroundExtension(background).definition.title)}`}
      </p>}
      {saving ? <form className="library-template-save" onSubmit={save}>
        <label className="field">{t('Sablon neve')}
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} required autoFocus disabled={busy} />
        </label>
        <button className="button primary" type="submit" disabled={!name.trim() || busy}><Save size={15} /> {t('Sablon mentése')}</button>
      </form> : <>
        <LibraryImport kinds={kinds} matches={(entry) => extensionsOnly || backgroundEntryMode(entry) === chosenMode}
          onRefresh={() => setRevision((value) => value + 1)} />
        {!extensionsOnly && <section aria-busy={loading}>
          <h3>{t('Saját háttérbeállítások')}</h3>
          {saved.length ? <div className="backup-grid">{saved.map(tile)}</div> :
            <p className="library-note">{t(loading ? 'Sablonok betöltése…' : 'Ehhez a módhoz még nincs saját mentés.')}</p>}
        </section>}
        <section aria-busy={loading}>
          <h3>{t('Külső háttérbővítmények')}</h3>
          {addons.length ? <div className="backup-grid">{addons.map(tile)}</div> :
            <p className="library-note">{t(loading ? 'Sablonok betöltése…' : 'Ehhez a módhoz nincs betölthető bővítmény.')}</p>}
        </section>
      </>}
      {feedback && <p className="library-note" role={feedback.error ? 'alert' : 'status'}>{t(feedback.text)}</p>}
    </div>
  </dialog>, document.body);
}

function BackgroundTile({ entry, image, settings, onApply }) {
  const builtIn = entry.source === 'bundled';
  const title = builtIn ? t(entry.title) : entry.title;
  const addon = entry.kind === 'background-extension';
  const mode = backgroundEntryMode(entry);
  const background = useMemo(() => addon ? previewBackgroundExtension(entry, image) : null, [addon, entry, image]);
  return <button className="backup-card background-library-tile" type="button"
    aria-label={t('{0} betöltése', title)} onClick={() => onApply(entry)}>
    {entry.preview ? <img src={entry.preview} alt="" loading="lazy" /> :
      addon && (mode !== 'image' || image) ? <div className="background-library-thumb"><Preview background={background} settings={settings} size={240} time={1} /></div> :
        <div className="library-thumbnail" aria-hidden="true">{addon ? <PackagePlus size={27} /> : <Image size={27} />}</div>}
    <span><strong>{title}</strong><small>{addon ? t(backgroundModes[mode]) : formatDate(entry.at, dateOptions)}</small></span>
  </button>;
}
