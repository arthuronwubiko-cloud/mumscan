import { useState } from 'react';
import { Plus, SlidersHorizontal, X } from 'lucide-react';
import {
  loadSensitivities,
  normalizeSensitivity,
  saveSensitivities,
  SENSITIVITY_PRESETS,
  SENSITIVITY_SUGGESTIONS,
} from '../core/preferences';
import { isSoundEnabled, playScanChime, setSoundEnabled } from '../core/sound';
import { getLabels } from '../core/uiLabels';
import type { AppLanguage } from '../types/scan';

interface PreferencesCardProps {
  appLanguage: AppLanguage;
  onNotify: (message: string) => void;
}

export function PreferencesCard({ appLanguage, onNotify }: PreferencesCardProps) {
  const labels = getLabels(appLanguage);
  const [items, setItems] = useState<string[]>(() => loadSensitivities());
  const [draft, setDraft] = useState('');
  const [soundOn, setSoundOn] = useState<boolean>(() => isSoundEnabled());

  const update = (next: string[]) => {
    const clean = Array.from(new Set(next.map(normalizeSensitivity).filter(Boolean)));
    setItems(clean);
    saveSensitivities(clean);
  };

  const add = (value: string) => {
    const clean = normalizeSensitivity(value);
    if (!clean) return;
    update([...items, clean]);
    setDraft('');
  };

  return (
    <section className="panel-card">
      <h2 className="section-heading" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <SlidersHorizontal size={22} color="var(--accent-primary)" />
        {labels.prefsHeading}
      </h2>
      <p className="section-lead">
        Tell MumScan what to avoid. If a scanned product contains any of these, a red warning appears
        at the top of the result.
      </p>

      <form
        style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}
        onSubmit={(e) => {
          e.preventDefault();
          add(draft);
        }}
      >
        <label htmlFor="sensitivity-input" className="sr-only">
          Add something to avoid
        </label>
        <input
          id="sensitivity-input"
          className="input"
          style={{ flex: '1 1 200px' }}
          placeholder="e.g. peanut, menthol, alcohol"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="btn btn-primary">
          <Plus size={18} />
          Add
        </button>
      </form>

      <div className="chip-row" style={{ marginTop: 12 }}>
        <span style={{ color: 'var(--text-muted)', fontSize: '0.88rem', width: '100%' }}>
          Preset bundles:
        </span>
        {SENSITIVITY_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="pill"
            style={{ cursor: 'pointer', minHeight: 36 }}
            onClick={() => {
              update([...items, ...preset.items]);
              onNotify(`Added ${preset.label} triggers.`);
            }}
          >
            + {preset.label}
          </button>
        ))}
      </div>

      {items.length > 0 ? (
        <div className="chip-row" style={{ marginTop: 12 }}>
          {items.map((item) => (
            <button
              key={item}
              type="button"
              className="pill pill-accent"
              style={{ cursor: 'pointer', minHeight: 36 }}
              aria-label={`Remove ${item}`}
              onClick={() => update(items.filter((x) => x !== item))}
            >
              {item}
              <X size={14} />
            </button>
          ))}
        </div>
      ) : (
        <div className="chip-row" style={{ marginTop: 12 }}>
          <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem', width: '100%' }}>
            Quick add:
          </span>
          {SENSITIVITY_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              className="pill"
              style={{ cursor: 'pointer', minHeight: 36 }}
              onClick={() => add(s)}
            >
              + {s}
            </button>
          ))}
        </div>
      )}

      <div className="toggle-row" style={{ marginTop: 14 }}>
        <label htmlFor="sound-toggle" style={{ fontWeight: 600 }}>
          Play a soft chime when a code is read
        </label>
        <input
          id="sound-toggle"
          type="checkbox"
          style={{ width: 28, height: 28, accentColor: 'var(--accent-primary)' }}
          checked={soundOn}
          onChange={(e) => {
            setSoundOn(e.target.checked);
            setSoundEnabled(e.target.checked);
            if (e.target.checked) playScanChime();
            onNotify(e.target.checked ? 'Scan chime turned on.' : 'Scan chime turned off.');
          }}
        />
      </div>
    </section>
  );
}
