import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Globe2,
  Smartphone,
  Sparkles,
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

  if (!open) return null;

  const strings = getStrings(appLanguage);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="onboarding-title">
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

        {/* Visual 3-Step Progress Bar */}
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

        {/* Step 1: Welcome, Language & Reading Comfort */}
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
                  Comfortable Reading Font (Includes Microsoft Fonts)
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

        {/* Step 2: How MumScan Protects & Helps You */}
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
              <Sparkles size={19} color="var(--accent-primary)" />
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

        {/* Step 3: Save to Home Screen & Start */}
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
              Keep MumScan on Your Home Screen
            </h3>
            <div className="detail-grid" style={{ margin: 0 }}>
              <div
                className="detail-row"
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}
              >
                <strong>On iPhone (Safari)</strong>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.93rem' }}>
                  Tap the <strong>Share</strong> icon at the bottom of Safari &rarr;{' '}
                  <strong>Add to Home Screen</strong>. It opens full-screen with the Greek{' '}
                  <strong>M</strong> icon and updates automatically whenever new features arrive.
                </span>
              </div>
              <div
                className="detail-row"
                style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}
              >
                <strong>Everything Stays Inside MumScan</strong>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.93rem' }}>
                  Visual Lens, ingredient breakdowns, safety warnings, and translations all run
                  right inside this screen—never sending you away to confusing pages.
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
