interface SkeletonCardProps {
  title?: string;
  subtitle?: string;
  rows?: number;
  compact?: boolean;
}

export function SkeletonCard({
  title,
  subtitle,
  rows = 3,
  compact = false,
}: SkeletonCardProps) {
  return (
    <div
      className={compact ? 'product-card' : 'panel-card'}
      role="status"
      aria-busy="true"
      aria-live="polite"
    >
      {title && (
        <div style={{ marginBottom: 10 }}>
          <strong style={{ display: 'block' }}>{title}</strong>
          {subtitle && (
            <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>{subtitle}</span>
          )}
        </div>
      )}
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 12 }}>
        <div className="skeleton-block skeleton-thumb" />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <div className="skeleton-block skeleton-pill" style={{ width: 92 }} />
            <div className="skeleton-block skeleton-pill" style={{ width: 72 }} />
          </div>
          <div className="skeleton-block skeleton-line" style={{ width: '78%' }} />
          <div className="skeleton-block skeleton-line" style={{ width: '52%' }} />
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {Array.from({ length: rows }).map((_, idx) => (
          <div
            key={idx}
            className="skeleton-block skeleton-line"
            style={{ width: idx % 2 === 0 ? '94%' : '76%' }}
          />
        ))}
      </div>
    </div>
  );
}
