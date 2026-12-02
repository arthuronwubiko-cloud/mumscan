import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Globe2,
  Smartphone,
  Type,
  X,
} from 'lucide-react';
import { CORE_LANGUAGES, getStrings } from '../core/i18n';
import type { AppLanguage, FontPreset } from '../types/scan';

interface OnboardingModalProps {
  open: boolean;
  appLanguage: AppLanguage;
  onSelectLanguage: (lang: AppLanguage) => void;
  fontPreset?: FontPreset;
  onChangeFontPreset?: (preset: FontPreset) => void;
  fontOptions?: Array<{ id: FontPreset; label: string }>;
  onClose: () => void;
}

export function OnboardingModal({
  open,
  appLanguage,
  onSelectLanguage,
  fontPreset,
  onChangeFontPreset,
  fontOptions,
  onClose,
}: OnboardingModalProps) {
  const [step, setStep] = useState<0 | 1 | 2>(0);

  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const strings = getStrings(appLanguage);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src="./favicon.svg" alt="MumScan Logo" width={36} height={36} />
            <div>
              <h2 id="onboarding-title" className="section-heading">
                {strings.onboardingTitle}
              </h2>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                Step {step + 1} of 3
              </span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-outline"
            style={{ minHeight: 40, padding: '6px 10px' }}
            aria-label="Close guide"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            marginTop: 14,
          }}
          aria-hidden="true"
        >
          {[0, 1, 2].map((idx) => (
            <div
              key={idx}
              style={{
                height: 6,
                borderRadius: 999,
                background: idx <= step ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                transition: 'background 0.2s ease',
              }}
            />
          ))}
        </div>

        {step === 0 && (
          <div style={{ marginTop: 18 }}>
            <p className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Globe2 size={18} color="var(--accent-primary)" />
              {strings.onboardingChooseLang}
            </p>
            <div className="segmented-row" style={{ marginTop: 8 }}>
              {CORE_LANGUAGES.map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  className={`seg-btn ${appLanguage === lang.code ? 'is-active' : ''}`}
                  onClick={() => onSelectLanguage(lang.code)}
                >
                  {lang.nativeName}
                </button>
              ))}
            </div>

            {fontOptions && fontPreset && onChangeFontPreset && (
              <div className="field-group" style={{ marginTop: 14, marginBottom: 0 }}>
                <label
                  htmlFor="modal-font-select"
                  className="field-label"
                  style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                >
                  <Type size={18} color="var(--accent-primary)" />
                  Reading Font
                </label>
                <select
                  id="modal-font-select"
                  className="select"
                  value={fontPreset}
                  onChange={(e) => onChangeFontPreset(e.target.value as FontPreset)}
                >
                  {fontOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div style={{ marginTop: 18 }}>
            <h3
              style={{
                margin: '0 0 10px',
                fontFamily: 'var(--font-display)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <BookOpen size={19} color="var(--accent-primary)" />
              {strings.onboardingGuideTitle}
            </h3>
            <div className="detail-grid" style={{ margin: 0 }}>
              {strings.onboardingSteps.map((item) => (
                <div
                  key={item.title}
                  className="detail-row"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 4,
                  }}
                >
                  <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <CheckCircle2 size={17} color="var(--accent-primary)" />
                    {item.title}
                  </strong>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.93rem' }}>
                    {item.body}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div style={{ marginTop: 18 }}>
            <h3
              style={{
                margin: '0 0 10px',
                fontFamily: 'var(--font-display)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Smartphone size={19} color="var(--accent-primary)" />
              Add MumScan to Your Home Screen
            </h3>
            <div className="detail-grid" style={{ margin: 0 }}>
              <div
                className="detail-row"
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}
              >
                <strong>iPhone (Safari)</strong>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.93rem' }}>
                  Tap <strong>Share</strong> at the bottom of Safari and choose{' '}
                  <strong>Add to Home Screen</strong>. It opens full-screen and stays up to date
                  automatically.
                </span>
              </div>
              <div
                className="detail-row"
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}
              >
                <strong>Food Facts, Prices &amp; Lens in One Place</strong>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.93rem' }}>
                  Nutrition panels, ingredient roles, store prices, and label translations all
                  display right here on screen.
                </span>
              </div>
            </div>
          </div>
        )}

        <div
          className="btn-row"
          style={{
            marginTop: 22,
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          {step === 0 ? (
            <button type="button" className="btn btn-outline" onClick={onClose}>
              Skip Guide
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setStep((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2) : 0))}
            >
              <ArrowLeft size={17} />
              Back
            </button>
          )}

          {step < 2 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setStep((s) => (s < 2 ? ((s + 1) as 0 | 1 | 2) : 2))}
            >
              Next
              <ArrowRight size={17} />
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={onClose}>
              <CheckCircle2 size={18} />
              {strings.onboardingStartBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
