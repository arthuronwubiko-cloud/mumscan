import { CheckCircle2, Globe2, X } from 'lucide-react';
import { CORE_LANGUAGES, getStrings } from '../core/i18n';
import type { AppLanguage } from '../types/scan';

interface OnboardingModalProps {
  open: boolean;
  appLanguage: AppLanguage;
  onSelectLanguage: (lang: AppLanguage) => void;
  onClose: () => void;
}

export function OnboardingModal({
  open,
  appLanguage,
  onSelectLanguage,
  onClose,
}: OnboardingModalProps) {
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
            <h2 id="onboarding-title" className="section-heading">
              {strings.onboardingTitle}
            </h2>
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
        </div>

        <div style={{ marginTop: 16 }}>
          <h3 style={{ margin: '0 0 10px', fontFamily: 'var(--font-display)' }}>
            {strings.onboardingGuideTitle}
          </h3>
          <div className="detail-grid" style={{ margin: 0 }}>
            {strings.onboardingSteps.map((step) => (
              <div
                key={step.title}
                className="detail-row"
                style={{
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 4,
                }}
              >
                <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <CheckCircle2 size={17} color="var(--accent-primary)" />
                  {step.title}
                </strong>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.93rem' }}>
                  {step.body}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="btn-row" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            {strings.onboardingStartBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
