import { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Download,
  Eye,
  Layers,
  Lock,
  QrCode,
  Scale,
  Search,
  Star,
  StickyNote,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { buildBatchShoppingList, safeFileName } from '../core/exports';
import {
  exportHistoryToCsv,
  exportHistoryToJson,
  exportHistoryToTxt,
  hashPrivacyPin,
  importScanHistoryFromJson,
  loadPrivacyPinHash,
  savePrivacyPinHash,
  type HistoryRetentionDays,
} from '../core/storage';
import { getLabels } from '../core/uiLabels';
import { copyText, downloadFile } from '../platform/bridge';
import type { AppLanguage, PayloadKind, ScanRecord } from '../types/scan';
import { CompareView } from './CompareView';

interface HistoryViewProps {
  appLanguage: AppLanguage;
  records: ScanRecord[];
  retention: HistoryRetentionDays;
  onChangeRetention: (days: HistoryRetentionDays) => void;
  onImportRecords: (merged: ScanRecord[], added: number) => void;
  onMakeQr?: (rawValue: string) => void;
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
  retention,
  onChangeRetention,
  onImportRecords,
  onMakeQr,
  onInspect,
  onToggleFavorite,
  onDeleteRecord,
  onUpdateNote,
  onClearAll,
  onNotify,
}: HistoryViewProps) {
  const labels = getLabels(appLanguage);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [groupDuplicates, setGroupDuplicates] = useState(true);
  const [confirmClear, setConfirmClear] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [pinHash, setPinHash] = useState<string | null>(() => loadPrivacyPinHash());
  const [unlocked, setUnlocked] = useState<boolean>(() => !loadPrivacyPinHash());
  const [pinInput, setPinInput] = useState('');
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [newPin, setNewPin] = useState('');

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

  const displayRows = useMemo(() => {
    if (!groupDuplicates) {
      return filtered.map((record) => ({ record, count: 1 }));
    }
    const grouped = new Map<string, { record: ScanRecord; count: number }>();
    for (const rec of filtered) {
      const existing = grouped.get(rec.rawValue);
      if (existing) {
        existing.count += 1;
      } else {
        grouped.set(rec.rawValue, { record: rec, count: 1 });
      }
    }
    return Array.from(grouped.values());
  }, [filtered, groupDuplicates]);

  const handleImportJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const { added, merged } = importScanHistoryFromJson(text, records);
      onImportRecords(merged, added);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not import that JSON backup.');
    }
  };

  const handleUnlockPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinHash) return;
    const candidate = await hashPrivacyPin(pinInput);
    if (candidate === pinHash) {
      setUnlocked(true);
      setPinInput('');
    } else {
      onNotify('Incorrect 4-digit PIN.');
    }
  };

  const handleSaveNewPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin.trim())) {
      onNotify('Enter exactly 4 digits for the PIN.');
      return;
    }
    const hash = await hashPrivacyPin(newPin.trim());
    savePrivacyPinHash(hash);
    setPinHash(hash);
    setUnlocked(true);
    setNewPin('');
    setShowPinSetup(false);
    onNotify('4-digit History Privacy PIN enabled.');
  };

  const handleExport = (type: 'csv' | 'json' | 'txt' | 'shopping') => {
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
    } else if (type === 'shopping') {
      downloadFile(
        safeFileName(`mumscan-shopping-list-${stamp}`, 'md'),
        buildBatchShoppingList(source),
        'text/markdown;charset=utf-8',
      );
      onNotify('Exported shopping list checklist.');
    } else {
      downloadFile(`mumcode-scans-${stamp}.txt`, exportHistoryToTxt(source));
      onNotify('Exported plain-text list.');
    }
  };

  if (pinHash && !unlocked) {
    return (
      <section className="panel-card" style={{ maxWidth: 460, margin: '0 auto' }}>
        <h2 className="section-heading">
          <Lock size={20} style={{ verticalAlign: 'text-bottom', marginRight: 8 }} />
          History Locked
        </h2>
        <p className="section-lead">Enter your 4-digit privacy PIN to view saved scans.</p>
        <form onSubmit={(e) => void handleUnlockPin(e)} className="btn-row" style={{ marginTop: 14 }}>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            className="input"
            style={{ width: 140 }}
            placeholder="••••"
            aria-label="4-digit privacy PIN"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
          />
          <button type="submit" className="btn btn-primary">
            <Unlock size={18} />
            Unlock
          </button>
        </form>
      </section>
    );
  }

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
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => importInputRef.current?.click()}
          >
            <Upload size={18} />
            Import JSON
          </button>
          <button type="button" className="btn btn-outline" onClick={() => handleExport('shopping')}>
            <CheckSquare size={18} />
            Shopping List
          </button>
          <button type="button" className="btn btn-outline" onClick={() => handleExport('txt')}>
            Export Text
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Import JSON scan backup"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImportJsonFile(file);
              e.target.value = '';
            }}
          />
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

      <div className="btn-row" style={{ marginBottom: 14, alignItems: 'center' }}>
        <button
          type="button"
          className={`btn ${groupDuplicates ? 'btn-warm' : 'btn-outline'}`}
          style={{ minHeight: 40, padding: '6px 12px' }}
          onClick={() => setGroupDuplicates((prev) => !prev)}
        >
          <Layers size={16} />
          {groupDuplicates ? 'Grouped Duplicates' : 'Show Every Scan'}
        </button>

        <label htmlFor="retention-select" className="sr-only">
          Auto-prune old scans
        </label>
        <select
          id="retention-select"
          className="select"
          style={{ width: 'auto', minHeight: 40 }}
          value={retention}
          onChange={(e) => onChangeRetention(e.target.value as HistoryRetentionDays)}
        >
          <option value="forever">Keep scans forever</option>
          <option value="30">Auto-prune after 30 days</option>
          <option value="90">Auto-prune after 90 days</option>
        </select>

        {!pinHash ? (
          <button
            type="button"
            className="btn btn-outline"
            style={{ minHeight: 40, padding: '6px 12px' }}
            onClick={() => setShowPinSetup((prev) => !prev)}
          >
            <Lock size={16} />
            Set PIN Lock
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 40, padding: '6px 12px' }}
              onClick={() => setUnlocked(false)}
            >
              <Lock size={16} />
              Lock Now
            </button>
            <button
              type="button"
              className="btn btn-outline"
              style={{ minHeight: 40, padding: '6px 12px' }}
              onClick={() => {
                savePrivacyPinHash(null);
                setPinHash(null);
                onNotify('Privacy PIN removed.');
              }}
            >
              Remove PIN
            </button>
          </>
        )}
      </div>

      {showPinSetup && !pinHash && (
        <form onSubmit={(e) => void handleSaveNewPin(e)} className="toggle-row" style={{ marginBottom: 12 }}>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            className="input"
            style={{ width: 150 }}
            placeholder="4-digit PIN"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
          />
          <button type="submit" className="btn btn-primary" style={{ minHeight: 40 }}>
            Save PIN
          </button>
        </form>
      )}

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

      {displayRows.length === 0 ? (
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
          {displayRows.map(({ record: rec, count }) => (
            <article key={rec.id} className="history-item">
              <div className="history-item-head">
                <div style={{ minWidth: 0 }}>
                  <div className="chip-row" style={{ marginBottom: 6 }}>
                    <span className="pill pill-accent">{rec.parsed.kindLabel}</span>
                    <span className="pill">{rec.parsed.formatLabel}</span>
                    {count > 1 && <span className="pill pill-accent">×{count}</span>}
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
                {onMakeQr && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ minHeight: 42, padding: '6px 14px' }}
                    onClick={() => onMakeQr(rec.rawValue)}
                  >
                    <QrCode size={17} />
                    Make QR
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
