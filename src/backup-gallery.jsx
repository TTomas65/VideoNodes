import { formatDate, locale, t } from './i18n';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FolderOpen, Search, Upload, X } from 'lucide-react';
import { listProjectBackups, openProjectBackup, starterBackup } from './project-storage';

const dateOptions = { dateStyle: 'medium', timeStyle: 'short' };
const entryTitle = (entry) => entry.source === 'starter' ? t(entry.title) : entry.title;

export function BackupGallery({ onSelect, onImportFile, onClose }) {
  const dialog = useRef(null);
  const title = useId();
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState([starterBackup]);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  const visible = entries.filter((entry) => entryTitle(entry).toLocaleLowerCase(locale()).includes(query.trim().toLocaleLowerCase(locale())));

  useEffect(() => {
    dialog.current.showModal();
    let active = true;
    listProjectBackups().then(({ entries, error }) => {
      if (!active) return;
      setEntries(entries);
      setError(error ?? '');
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function select(entry) {
    setOpening(true);
    setError('');
    try {
      const project = await openProjectBackup(entry);
      if (dialog.current?.open && onSelect(project, entry)) dialog.current.close();
    } catch (issue) {
      setError(issue.uiMessage ?? issue.message);
    } finally {
      setOpening(false);
    }
  }

  return createPortal(<dialog ref={dialog} className="backup-dialog" aria-labelledby={title} onClose={onClose} onKeyDown={(event) => event.stopPropagation()}>
    <header>
      <FolderOpen size={19} />
      <h2 id={title}>{t("Projekt importálása")}</h2>
      <button type="button" className="icon-button" aria-label={t("Projektválasztó bezárása")} onClick={() => dialog.current.close()}><X size={18} /></button>
    </header>
    <div className="backup-tools">
      <label className="backup-search"><Search size={16} /><input aria-label={t("Projekt keresése")} placeholder={t("Projekt keresése…")} value={query}
        onChange={(event) => setQuery(event.target.value)} /></label>
      <button type="button" className="button" onClick={() => { dialog.current.close(); onImportFile(); }}><Upload size={15} /> {t("JSON-fájl megnyitása")}</button>
    </div>
    {error && <p className="backup-message" role="alert">{t(error)}</p>}
    <div className="backup-grid" aria-busy={loading || opening}>
      {visible.map((entry) => <button type="button" className="backup-card" key={entry.id} disabled={opening} onClick={() => select(entry)}>
        <img src={entry.preview} alt="" loading="lazy" />
        <span><strong>{entryTitle(entry)}</strong><small>{entry.source === 'starter' ? t("Kezdőprojekt") : formatDate(entry.at, dateOptions)}</small></span>
      </button>)}
      {visible.length === 0 && <p className="backup-message">{loading ? t("Mentések betöltése…") : t("Nincs találat.")}</p>}
    </div>
  </dialog>, document.body);
}
