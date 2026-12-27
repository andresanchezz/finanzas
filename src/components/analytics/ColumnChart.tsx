import React, { useEffect, useState } from 'react';
import type { ColumnBucket } from '../../lib/finance';
import { formatMoney } from '../../lib/format';
import type { Currency } from '../../types/finance';

interface ColumnChartProps {
  buckets: ColumnBucket[];
  currency: Currency;
}

export const ColumnChart: React.FC<ColumnChartProps> = ({ buckets, currency }) => {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  useEffect(() => {
    setSelectedKey(null);
  }, [buckets]);

  const maxVal = Math.max(
    1,
    ...buckets.map((b) => Math.max(b.income, b.expense)),
  );
  const hasAny = buckets.some((b) => b.income > 0 || b.expense > 0);
  const selectedBucket = buckets.find((b) => b.key === selectedKey) ?? null;

  const chartHeight = 148;
  const topPad = 14;
  const bottomPad = 24;
  const usableHeight = chartHeight - topPad - bottomPad;
  const width = Math.max(320, buckets.length * 36);
  const slotWidth = width / Math.max(1, buckets.length);
  const barWidth = Math.min(12, Math.max(5, slotWidth * 0.28));

  return (
    <div className="chart-card">
      <div className="chart-head">
        <h2 className="chart-title">Ingresos vs. Egresos</h2>
        <div className="row-gap" style={{ gap: 10, fontSize: 11.5 }}>
          <span className="row-gap" style={{ gap: 4 }}>
            <span className="tx-dot" style={{ background: 'var(--income)' }} />
            Ingresos
          </span>
          <span className="row-gap" style={{ gap: 4 }}>
            <span className="tx-dot" style={{ background: 'var(--expense)' }} />
            Egresos
          </span>
        </div>
      </div>

      {selectedBucket && (
        <div
          className="kv-list"
          style={{ background: 'var(--surface-alt)' }}
        >
          <div className="kv-row" style={{ padding: '8px 10px' }}>
            <strong style={{ fontSize: 13 }}>{selectedBucket.fullLabel}</strong>
          </div>
          <div className="kv-row" style={{ padding: '7px 10px' }}>
            <span className="kv-label" style={{ fontSize: 12.5 }}>Ingresos</span>
            <span className="mono text-income" style={{ fontWeight: 600, fontSize: 13.5 }}>
              +{formatMoney(selectedBucket.income, currency)}
            </span>
          </div>
          <div className="kv-row" style={{ padding: '7px 10px' }}>
            <span className="kv-label" style={{ fontSize: 12.5 }}>Egresos</span>
            <span className="mono text-expense" style={{ fontWeight: 600, fontSize: 13.5 }}>
              -{formatMoney(selectedBucket.expense, currency)}
            </span>
          </div>
        </div>
      )}

      {!hasAny ? (
        <div className="empty-state" style={{ borderStyle: 'solid' }}>
          Sin movimientos en este periodo para graficar.
        </div>
      ) : (
        <div style={{ width: '100%', overflowX: 'auto' }}>
          <svg
            viewBox={`0 0 ${width} ${chartHeight}`}
            width="100%"
            style={{ display: 'block', minHeight: 152 }}
            aria-label="Gráfico de columnas ingresos y egresos"
          >
            {/* Horizontal grid hairlines */}
            {[0, 0.5, 1].map((ratio) => {
              const y = topPad + usableHeight * (1 - ratio);
              return (
                <g key={ratio}>
                  <line
                    x1={0}
                    x2={width}
                    y1={y}
                    y2={y}
                    stroke="var(--border)"
                    strokeWidth={1}
                    strokeDasharray={ratio === 0 ? undefined : '2 3'}
                  />
                  {ratio > 0 && (
                    <text
                      x={2}
                      y={y - 3}
                      fill="var(--ink-muted)"
                      fontSize="9"
                      fontFamily="var(--font-mono)"
                    >
                      {formatMoney(maxVal * ratio, currency, { compact: true })}
                    </text>
                  )}
                </g>
              );
            })}

            {buckets.map((b, idx) => {
              const cx = idx * slotWidth + slotWidth / 2;
              const incH = (b.income / maxVal) * usableHeight;
              const expH = (b.expense / maxVal) * usableHeight;
              const baseY = topPad + usableHeight;
              const isSelected = selectedKey === b.key;

              return (
                <g
                  key={b.key}
                  style={{ cursor: 'pointer' }}
                  onClick={() =>
                    setSelectedKey((prev) => (prev === b.key ? null : b.key))
                  }
                >
                  {/* Tap hit box */}
                  <rect
                    x={idx * slotWidth}
                    y={0}
                    width={slotWidth}
                    height={chartHeight}
                    fill={isSelected ? 'var(--surface-alt)' : 'transparent'}
                    opacity={isSelected ? 0.7 : 0}
                  />

                  {/* Income bar */}
                  {b.income > 0 && (
                    <rect
                      x={cx - barWidth - 1}
                      y={baseY - Math.max(2, incH)}
                      width={barWidth}
                      height={Math.max(2, incH)}
                      rx={1.5}
                      fill="var(--income)"
                    />
                  )}

                  {/* Expense bar */}
                  {b.expense > 0 && (
                    <rect
                      x={cx + 1}
                      y={baseY - Math.max(2, expH)}
                      width={barWidth}
                      height={Math.max(2, expH)}
                      rx={1.5}
                      fill="var(--expense)"
                    />
                  )}

                  {/* X label */}
                  <text
                    x={cx}
                    y={chartHeight - 6}
                    textAnchor="middle"
                    fill={isSelected ? 'var(--ink)' : 'var(--ink-muted)'}
                    fontWeight={isSelected ? 700 : 500}
                    fontSize={buckets.length > 8 ? '9' : '10.5'}
                  >
                    {b.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
    </div>
  );
};
