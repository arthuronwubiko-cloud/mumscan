import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { lookupProductByBarcode, type OpenFoodFactsProduct } from '../core/productLookup';
import type { ScanRecord } from '../types/scan';
import { SkeletonCard } from './SkeletonCard';

interface CompareViewProps {
  records: ScanRecord[];
  onClose: () => void;
}

interface Column {
  code: string;
  product: OpenFoodFactsProduct | null;
}

function numberOrDash(value?: number, unit = ''): string {
  return value === undefined ? '—' : `${value}${unit}`;
}

export function CompareView({ records, onClose }: CompareViewProps) {
  const [columns, setColumns] = useState<Column[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setColumns(null);
    Promise.all(
      records.map(async (rec) => {
        const code = rec.parsed.product?.code ?? rec.rawValue;
        try {
          return { code, product: await lookupProductByBarcode(code) };
        } catch {
          return { code, product: null };
        }
      }),
    ).then((result) => {
      if (!cancelled) setColumns(result);
    });
    return () => {
      cancelled = true;
    };
  }, [records]);

  const rows: Array<{ label: string; get: (p: OpenFoodFactsProduct) => string }> = [
    { label: 'Name', get: (p) => p.name ?? 'Unnamed product' },
    { label: 'Brand', get: (p) => p.brand ?? '—' },
    { label: 'Nutri-Score', get: (p) => p.nutriscoreGrade ?? '—' },
    { label: 'Calories /100g', get: (p) => numberOrDash(p.nutritionFacts?.energyKcal, ' kcal') },
    { label: 'Sugars /100g', get: (p) => numberOrDash(p.nutritionFacts?.sugars, ' g') },
    { label: 'Fat /100g', get: (p) => numberOrDash(p.nutritionFacts?.fat, ' g') },
    { label: 'Salt /100g', get: (p) => numberOrDash(p.nutritionFacts?.salt, ' g') },
    { label: 'Protein /100g', get: (p) => numberOrDash(p.nutritionFacts?.protein, ' g') },
    { label: 'Allergens', get: (p) => (p.allergens.length ? p.allergens.join(', ') : 'None listed') },
    { label: 'Typical price', get: (p) => p.priceRange ?? '—' },
  ];

  return (
    <section className="panel-card" style={{ marginBottom: 16 }} aria-label="Product comparison">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <h3 style={{ margin: 0, fontFamily: 'var(--font-display)' }}>Side-by-Side Comparison</h3>
        <button
          type="button"
          className="btn btn-outline"
          style={{ minHeight: 40, padding: '6px 10px' }}
          aria-label="Close comparison"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>

      {!columns && (
        <div style={{ marginTop: 12 }}>
          <SkeletonCard compact title="Loading both products..." rows={2} />
        </div>
      )}

      {columns && (
        <div style={{ overflowX: 'auto', marginTop: 12 }}>
          <table className="compare-table">
            <thead>
              <tr>
                <th scope="col">&nbsp;</th>
                {columns.map((col) => (
                  <th key={col.code} scope="col">
                    {col.code}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.label}>
                  <th scope="row">{row.label}</th>
                  {columns.map((col) => (
                    <td key={`${row.label}-${col.code}`}>
                      {col.product?.found ? row.get(col.product) : 'Not found'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
