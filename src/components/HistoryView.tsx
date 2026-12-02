import { useMemo, useState } from 'react';
import { Copy, Download, Eye, Scale, Search, Star, StickyNote, Trash2 } from 'lucide-react';
import {
  exportHistoryToCsv,
  exportHistoryToJson,
  exportHistoryToTxt,
} from '../core/storage';
import { getLabels } from '../core/uiLabels';
import { copyText, downloadFile } from '../platform/bridge';
import type { AppLanguage, PayloadKind, ScanRecord } from '../types/scan';
import { CompareView } from './CompareView';

interface HistoryViewProps {
  appLanguage: AppLanguage;
  records: ScanRecord[];
  onInspect: (record: ScanRecord) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteRecord: (id: string) => void;
  onUpdateNote: (id: string, note: string) => void;
  onClearAll: () => void;
  onNotify: (message: string) => void;
}

type HistoryFilter = 'all' | 'favorites' | PayloadKind;

const FILTER_OPTIONS: Array<{ id: HistoryFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'url', label: 'Websites' },
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'product', label: 'Products' },
  { id: 'contact', label: 'Contacts' },
  { id: 'text', label: 'Notes' },
];

export function HistoryView({
  appLanguage,
  records,
  onInspect,
  onToggleFavorite,
  onDeleteRecord,
  onUpdateNote,
  onClearAll,
  onNotify,
}: HistoryViewProps) {
  const labels = getLabels(appLanguage);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [confirmClear, setConfirmClear] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const compareRecords = useMemo(
    () => compareIds.map((id) => records.find((r) => r.id === id)).filter((r): r is ScanRecord => Boolean(r)),
    [compareIds, records],
  );

  const toggleCompare = (id: string) => {
    setShowCompare(false);
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1]!, id];
      return [...prev, id];
    });
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      if (filter === 'favorites' && !rec.favorite) return false;
      if (filter !== 'all' && filter !== 'favorites' && rec.parsed.kind !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.parsed.title.toLowerCase().includes(q) ||
        rec.parsed.kindLabel.toLowerCase().includes(q) ||
        rec.rawValue.toLowerCase().includes(q) ||
        (rec.note ?? '').toLowerCase().includes(q)
      );
    });
  }, [records, filter, query]);

  const handleExport = (type: 'csv' | 'json' | 'txt') => {
    const source = filtered.length > 0 ? filtered : records;
    if (source.length === 0) {
      onNotify('There are no saved scans to export yet.');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    if (type === 'csv') {
      downloadFile(`mumcode-scans-${stamp}.csv`, exportHistoryToCsv(source), 'text/csv;charset=utf-8');
      onNotify('Exported spreadsheet-safe CSV file.');
    } else if (type === 'json') {
      downloadFile(
        `mumcode-scans-${stamp}.json`,
        exportHistoryToJson(source),
        'application/json;charset=utf-8',
      );
      onNotify('Exported JSON backup file.');
    } else {
      downloadFile(`mumcode-scans-${stamp}.txt`, exportHistoryToTxt(source));
      onNotify('Exported plain-text list.');
    }
  };

  return (
    <section className="panel-card">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
        }}
      >
        <div>
          <h2 className="section-heading">{labels.savedHeading}</h2>
          <p className="section-lead">
            Stored locally on this device. Search anytime or export to Excel or Apple Numbers.
          </p>
        </div>

        <div className="btn-row">
          <button type="button" className="btn btn-secondary" onClick={() => handleExport('csv')}>
            <Download size={18} />
            Export CSV
          </button>
          <button type="button" className="btn btn-outline" onClick={() => handleExport('json')}>
            Export JSON
          </button>
          <button type="button" className="btn btn-outline" onClick={() => handleExport('txt')}>
            Export Text
          </button>
          {records.length > 0 &&
            (!confirmClear ? (
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => setConfirmClear(true)}
              >
                <Trash2 size={18} />
                Clear History
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                  onNotify('Cleared all saved scans from this device.');
                }}
              >
                Confirm Clear All?
              </button>
            ))}
        </div>
      </div>

      <div className="field-group" style={{ marginTop: 18 }}>
        <label htmlFor="history-search" className="sr-only">
          Search saved scans
        </label>
        <div style={{ position: 'relative' }}>
          <Search
            size={18}
            style={{
              position: 'absolute',
              left: 14,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              pointerEvents: 'none',
            }}
          />
          <input
            id="history-search"
            className="input"
            style={{ paddingLeft: 42 }}
            placeholder="Search by website, Wi-Fi name, or product number..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="segmented-row">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`seg-btn ${filter === opt.id ? 'is-active' : ''}`}
            onClick={() => setFilter(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {compareIds.length > 0 && (
        <div className="toggle-row" style={{ marginBottom: 12 }}>
          <span>
            {compareIds.length === 2
              ? 'Two products picked.'
              : 'Pick one more product to compare.'}
          </span>
          <button
            type="button"
            className="btn btn-primary"
            style={{ minHeight: 42 }}
            disabled={compareIds.length < 2}
            onClick={() => setShowCompare(true)}
          >
            <Scale size={17} />
            {labels.compare}
          </button>
        </div>
      )}

      {showCompare && compareRecords.length === 2 && (
        <CompareView records={compareRecords} onClose={() => setShowCompare(false)} />
      )}

      {filtered.length === 0 ? (
        <div
          style={{
            padding: 28,
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-subtle)',
            textAlign: 'center',
            color: 'var(--text-muted)',
          }}
        >
          {records.length === 0
            ? 'You have no saved scans yet. Try scanning a code or tapping one of the example buttons on the Scan screen.'
            : 'No saved scans match that search or filter.'}
        </div>
      ) : (
        <div className="detail-grid">
          {filtered.map((rec) => (
            <article key={rec.id} className="history-item">
              <div className="history-item-head">
                <div style={{ minWidth: 0 }}>
                  <div className="chip-row" style={{ marginBottom: 6 }}>
                    <span className="pill pill-accent">{rec.parsed.kindLabel}</span>
                    <span className="pill">{rec.parsed.formatLabel}</span>
                    {rec.parsed.safety && (
                      <span
                        className="pill"
                        style={{
                          background:
                            rec.parsed.safety.level === 'safe'
                              ? 'var(--status-safe-bg)'
                              : rec.parsed.safety.level === 'caution'
                                ? 'var(--status-caution-bg)'
                                : 'var(--status-danger-bg)',
                          color:
                            rec.parsed.safety.level === 'safe'
                              ? 'var(--status-safe)'
                              : rec.parsed.safety.level === 'caution'
                                ? 'var(--status-caution)'
                                : 'var(--status-danger)',
                        }}
                      >
                        {rec.parsed.safety.level === 'safe'
                          ? 'Safe Link'
                          : rec.parsed.safety.level === 'caution'
                            ? 'Double-Check'
                            : 'Suspicious'}
                      </span>
                    )}
                  </div>
                  <h3 style={{ margin: '0 0 4px', wordBreak: 'break-word' }}>{rec.parsed.title}</h3>
                  <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)' }}>
                    {new Date(rec.scannedAt).toLocaleString()}
                  </div>
                </div>

                <button
                  type="button"
                  className={`btn ${rec.favorite ? 'btn-warm' : 'btn-outline'}`}
                  style={{ minHeight: 42, padding: '6px 12px' }}
                  aria-label={rec.favorite ? 'Remove favorite' : 'Mark as favorite'}
                  onClick={() => onToggleFavorite(rec.id)}
                >
                  <Star size={17} fill={rec.favorite ? 'currentColor' : 'none'} />
                  {rec.favorite ? 'Saved' : 'Star'}
                </button>
              </div>

              <div className="mono-box" style={{ margin: 0 }}>
                {rec.rawValue}
              </div>

              {rec.note && editingNoteId !== rec.id && (
                <p style={{ margin: 0, fontSize: '0.95rem' }}>
                  <strong>My note:</strong> {rec.note}
                </p>
              )}

              {editingNoteId === rec.id && (
                <div>
                  <label htmlFor={`note-${rec.id}`} className="sr-only">
                    Note for {rec.parsed.title}
                  </label>
                  <textarea
                    id={`note-${rec.id}`}
                    className="note-box"
                    value={noteDraft}
                    maxLength={300}
                    placeholder="e.g. Mum's cream, apply twice daily"
                    onChange={(e) => setNoteDraft(e.target.value)}
                  />
                  <div className="btn-row" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      style={{ minHeight: 42 }}
                      onClick={() => {
                        onUpdateNote(rec.id, noteDraft.trim());
                        setEditingNoteId(null);
                        onNotify('Note saved.');
                      }}
                    >
                      Save Note
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline"
                      style={{ minHeight: 42 }}
                      onClick={() => setEditingNoteId(null)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: 42, padding: '6px 14px' }}
                  onClick={() => onInspect(rec)}
                >
                  <Eye size={17} />
                  Open Details
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 42, padding: '6px 14px' }}
                  onClick={() => {
                    setEditingNoteId(rec.id);
                    setNoteDraft(rec.note ?? '');
                  }}
                >
                  <StickyNote size={17} />
                  {rec.note ? 'Edit Note' : labels.addNote}
                </button>
                {rec.parsed.kind === 'product' && (
                  <button
                    type="button"
                    className={`btn ${compareIds.includes(rec.id) ? 'btn-warm' : 'btn-outline'}`}
                    style={{ minHeight: 42, padding: '6px 14px' }}
                    aria-pressed={compareIds.includes(rec.id)}
                    onClick={() => toggleCompare(rec.id)}
                  >
                    <Scale size={17} />
                    {compareIds.includes(rec.id) ? 'Picked' : labels.compare}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 42, padding: '6px 14px' }}
                  onClick={async () => {
                    const ok = await copyText(rec.rawValue);
                    onNotify(ok ? 'Copied to clipboard!' : 'Could not copy automatically.');
                  }}
                >
                  <Copy size={17} />
                  Copy
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ minHeight: 42, padding: '6px 14px' }}
                  onClick={() => onDeleteRecord(rec.id)}
                >
                  <Trash2 size={17} />
                  Remove
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
