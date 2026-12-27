import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { CategoryBreakdown } from '../../lib/finance';
import { formatMoney } from '../../lib/format';
import type { Currency } from '../../types/finance';

interface DonutChartProps {
  items: CategoryBreakdown[];
  total: number;
  currency: Currency;
  mode: 'expense' | 'income';
  onModeChange: (mode: 'expense' | 'income') => void;
}

export const DonutChart: React.FC<DonutChartProps> = ({
  items,
  total,
  currency,
  mode,
  onModeChange,
}) => {
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  const radius = 64;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * radius;

  // Build SVG dash segments
  let cumulative = 0;
  const segments = items.map((item) => {
    const fraction = total > 0 ? item.amount / total : 0;
    const length = fraction * circumference;
    const offset = -cumulative;
    cumulative += length;
    return {
      key: item.categoryId ?? '__none__',
      item,
      length,
      offset,
    };
  });

  const activeSeg = segments.find((s) => s.key === expandedKey);

  return (
    <div className="chart-card">
      <div className="chart-head">
        <h2 className="chart-title">Por categoría (%)</h2>
        <div className="row-gap" style={{ gap: 4 }}>
          <button
            type="button"
            className={`chip ${mode === 'expense' ? 'selected' : ''}`}
            style={{ padding: '4px 9px', fontSize: 12 }}
            onClick={() => {
              onModeChange('expense');
              setExpandedKey(null);
            }}
          >
            Gastos
          </button>
          <button
            type="button"
            className={`chip ${mode === 'income' ? 'selected' : ''}`}
            style={{ padding: '4px 9px', fontSize: 12 }}
            onClick={() => {
              onModeChange('income');
              setExpandedKey(null);
            }}
          >
            Ingresos
          </button>
        </div>
      </div>

      {items.length === 0 || total <= 0 ? (
        <div className="empty-state" style={{ borderStyle: 'solid' }}>
          Sin {mode === 'expense' ? 'gastos' : 'ingresos'} registrados en este periodo.
        </div>
      ) : (
        <div className="donut-layout">
          <div style={{ position: 'relative', width: 176, height: 176 }}>
            <svg
              viewBox="0 0 176 176"
              width="176"
              height="176"
              aria-label="Gráfico de torta por categoría"
            >
              <circle
                cx="88"
                cy="88"
                r={radius}
                fill="none"
                stroke="var(--surface-alt)"
                strokeWidth={strokeWidth}
              />
              <g transform="rotate(-90 88 88)">
                {segments.map((seg) => {
                  const isSelected = seg.key === expandedKey;
                  const dimmed = Boolean(expandedKey && !isSelected);
                  return (
                    <circle
                      key={seg.key}
                      cx="88"
                      cy="88"
                      r={radius}
                      fill="none"
                      stroke={seg.item.color}
                      strokeWidth={isSelected ? strokeWidth + 4 : strokeWidth}
                      strokeDasharray={`${Math.max(0, seg.length - 1.2)} ${circumference}`}
                      strokeDashoffset={seg.offset}
                      style={{
                        cursor: 'pointer',
                        opacity: dimmed ? 0.35 : 1,
                        transition: 'opacity 140ms ease, stroke-width 140ms ease',
                      }}
                      onClick={() =>
                        setExpandedKey((prev) => (prev === seg.key ? null : seg.key))
                      }
                    />
                  );
                })}
              </g>
            </svg>
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                padding: '0 26px',
                textAlign: 'center',
              }}
            >
              <span
                className="text-muted"
                style={{
                  fontSize: 10.5,
                  fontWeight: 600,
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  maxWidth: '100%',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {activeSeg ? activeSeg.item.name : 'Total'}
              </span>
              <span className="mono" style={{ fontSize: 14, fontWeight: 700, marginTop: 2 }}>
                {formatMoney(activeSeg ? activeSeg.item.amount : total, currency, {
                  compact: currency === 'COP' && (activeSeg ? activeSeg.item.amount : total) >= 1_000_000,
                })}
              </span>
              {activeSeg && (
                <span className="mono text-secondary" style={{ fontSize: 11 }}>
                  {activeSeg.item.percentage}%
                </span>
              )}
            </div>
          </div>

          {/* Tactile category selector tiles (>= 44px touch targets for small slices like 1%) */}
          <div className="donut-selector-grid" role="group" aria-label="Seleccionar categoría">
            {items.map((item) => {
              const key = item.categoryId ?? '__none__';
              const isSelected = expandedKey === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={isSelected}
                  className={`donut-cat-tile ${isSelected ? 'selected' : ''}`}
                  onClick={() =>
                    setExpandedKey((prev) => (prev === key ? null : key))
                  }
                >
                  <span
                    className="donut-tile-swatch"
                    style={{ backgroundColor: item.color }}
                  />
                  <span>{item.name}</span>
                  <span className="donut-tile-pct mono">{item.percentage}%</span>
                </button>
              );
            })}
          </div>

          <div className="breakdown-list">
            {items.map((item) => {
              const key = item.categoryId ?? '__none__';
              const isOpen = expandedKey === key;
              const hasSubs =
                item.subcategories.length > 1 ||
                (item.subcategories.length === 1 &&
                  item.subcategories[0].subcategoryId !== null);

              return (
                <div key={key} className="breakdown-row">
                  <button
                    type="button"
                    className="breakdown-trigger"
                    onClick={() => setExpandedKey((prev) => (prev === key ? null : key))}
                  >
                    <div className="row-gap" style={{ minWidth: 0, flex: 1 }}>
                      <span
                        className="tx-dot"
                        style={{ backgroundColor: item.color }}
                      />
                      <span
                        style={{
                          fontSize: 13.5,
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.name}
                      </span>
                      {hasSubs &&
                        (isOpen ? (
                          <ChevronDown size={14} className="text-muted" />
                        ) : (
                          <ChevronRight size={14} className="text-muted" />
                        ))}
                    </div>

                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div className="mono" style={{ fontSize: 13.5, fontWeight: 600 }}>
                        {formatMoney(item.amount, currency)}
                      </div>
                      <div
                        className="mono text-muted"
                        style={{ fontSize: 11, display: 'flex', gap: 6, justifyContent: 'flex-end' }}
                      >
                        <span>{item.percentage}%</span>
                        {item.deltaPct !== null && (
                          <span
                            className={
                              mode === 'expense'
                                ? item.deltaPct > 0
                                  ? 'text-expense'
                                  : item.deltaPct < 0
                                    ? 'text-income'
                                    : ''
                                : item.deltaPct > 0
                                  ? 'text-income'
                                  : item.deltaPct < 0
                                    ? 'text-expense'
                                    : ''
                            }
                          >
                            {item.deltaPct > 0 ? `+${item.deltaPct}%` : `${item.deltaPct}%`}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {isOpen && hasSubs && (
                    <div className="breakdown-sublist">
                      {item.subcategories.map((sub) => (
                        <div
                          key={sub.subcategoryId ?? '__none__'}
                          className="breakdown-subitem"
                        >
                          <span>{sub.name}</span>
                          <span className="mono">
                            {formatMoney(sub.amount, currency)} ({sub.percentage}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
