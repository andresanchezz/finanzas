import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Handshake,
  Plus,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { formatShortDate } from '../../lib/dates';
import { computeDebtsSummary, getDebtRemaining } from '../../lib/finance';
import { formatMoney } from '../../lib/format';
import type { Debt } from '../../types/finance';

interface DebtsSectionProps {
  onAdd: () => void;
  onOpenDebt: (debt: Debt) => void;
  onAddPayment: (debt: Debt) => void;
}

export const DebtsSection: React.FC<DebtsSectionProps> = ({
  onAdd,
  onOpenDebt,
  onAddPayment,
}) => {
  const { dataset } = useFinance();
  const [showSettled, setShowSettled] = useState(false);

  const { pending, settled } = useMemo(() => {
    const p: Debt[] = [];
    const s: Debt[] = [];
    for (const d of dataset.debts) {
      if (d.settled) s.push(d);
      else p.push(d);
    }
    return { pending: p, settled: s };
  }, [dataset.debts]);

  const summary = useMemo(() => computeDebtsSummary(dataset.debts), [dataset.debts]);

  const renderRow = (debt: Debt) => {
    const isOwedToMe = debt.direction === 'owed_to_me';
    const remaining = getDebtRemaining(debt);
    const hasPartial = debt.paidAmount > 0 && !debt.settled;
    const progressPct =
      debt.amount > 0 ? Math.min(100, Math.round((debt.paidAmount / debt.amount) * 100)) : 0;

    return (
      <div
        key={debt.id}
        className={`auto-row ${debt.settled ? 'is-paused' : ''}`}
        style={{ padding: 0, flexDirection: 'column', gap: 0 }}
      >
        <div style={{ display: 'flex', alignItems: 'stretch', width: '100%' }}>
          <button
            type="button"
            onClick={() => onOpenDebt(debt)}
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 10,
              padding: '11px 12px',
              textAlign: 'left',
            }}
          >
            <div className="auto-row-main">
              <div className="auto-row-title">
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {debt.person}
                </span>
                {debt.settled && <span className="auto-badge">Saldada</span>}
                {hasPartial && <span className="auto-badge">{progressPct}%</span>}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                  marginTop: 3,
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  lineHeight: 1.35,
                }}
              >
                <span className="mono">{formatShortDate(debt.date)}</span>
                <span
                  style={{
                    fontWeight: 600,
                    color: isOwedToMe ? 'var(--income)' : 'var(--expense)',
                  }}
                >
                  {isOwedToMe ? 'Me deben' : 'Debo'}
                </span>
                {debt.note.trim() && (
                  <span style={{ color: 'var(--ink-secondary)' }}>
                    {debt.note.trim()}
                  </span>
                )}
                {hasPartial && (
                  <span className="mono">
                    Abonado {formatMoney(debt.paidAmount, debt.currency)} de{' '}
                    {formatMoney(debt.amount, debt.currency)}
                  </span>
                )}
              </div>
            </div>

            <div className="row-gap" style={{ gap: 4, flexShrink: 0 }}>
              <div className="tx-right">
                <div
                  className={`tx-amount amount ${
                    isOwedToMe ? 'text-income' : 'text-expense'
                  }`}
                >
                  {isOwedToMe ? '+' : '-'}
                  {formatMoney(debt.settled ? debt.amount : remaining, debt.currency)}
                </div>
                {hasPartial && <div className="tx-sub-amount">Pendiente</div>}
              </div>
              <ChevronRight
                size={15}
                style={{ color: 'var(--ink-muted)', flexShrink: 0, marginTop: 2 }}
              />
            </div>
          </button>

          {!debt.settled && (
            <button
              type="button"
              disabled={debt.id.startsWith('temp-')}
              aria-label={`Registrar abono para ${debt.person}`}
              title="Registrar abono o saldar"
              onClick={() => onAddPayment(debt)}
              style={{
                minWidth: 46,
                minHeight: 44,
                padding: '0 10px',
                flexShrink: 0,
                display: 'inline-flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                borderLeft: '1px solid var(--border)',
                color: 'var(--ink-secondary)',
                fontSize: 10.5,
                fontWeight: 600,
              }}
            >
              <Plus size={15} />
              <span>Abonar</span>
            </button>
          )}
        </div>

        {/* Subtle progress bar when partially paid */}
        {hasPartial && (
          <div
            style={{
              width: '100%',
              height: 3,
              background: 'var(--surface-alt)',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                background: isOwedToMe ? 'var(--income)' : 'var(--expense)',
                transition: 'width 180ms ease',
              }}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <section aria-label="Deudas" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="section-header" style={{ marginBottom: 0 }}>
        <div className="section-label">
          <Handshake size={13} />
          <span>Deudas</span>
          <span className="count-tag">{pending.length}</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ height: 28 }}
          onClick={onAdd}
        >
          <Plus size={14} />
          Deuda
        </button>
      </div>

      {/* Separate 1-datum-per-row remaining totals */}
      {pending.length > 0 && (
        <div className="kv-list">
          {summary.owedToMeCop > 0 && (
            <div className="kv-row" style={{ padding: '10px 14px' }}>
              <span className="kv-label">Me deben (COP)</span>
              <span className="kv-value amount text-income" style={{ fontSize: 15 }}>
                +{formatMoney(summary.owedToMeCop, 'COP')}
              </span>
            </div>
          )}
          {summary.iOweCop > 0 && (
            <div className="kv-row" style={{ padding: '10px 14px' }}>
              <span className="kv-label">Debo (COP)</span>
              <span className="kv-value amount text-expense" style={{ fontSize: 15 }}>
                -{formatMoney(summary.iOweCop, 'COP')}
              </span>
            </div>
          )}
          {summary.owedToMeUsd > 0 && (
            <div className="kv-row" style={{ padding: '10px 14px' }}>
              <span className="kv-label">Me deben (USD)</span>
              <span className="kv-value amount text-income" style={{ fontSize: 15 }}>
                +{formatMoney(summary.owedToMeUsd, 'USD')}
              </span>
            </div>
          )}
          {summary.iOweUsd > 0 && (
            <div className="kv-row" style={{ padding: '10px 14px' }}>
              <span className="kv-label">Debo (USD)</span>
              <span className="kv-value amount text-expense" style={{ fontSize: 15 }}>
                -{formatMoney(summary.iOweUsd, 'USD')}
              </span>
            </div>
          )}
        </div>
      )}

      {pending.length === 0 ? (
        <div className="empty-state">Sin deudas pendientes</div>
      ) : (
        <div className="auto-panel">
          <div className="auto-list">{pending.map(renderRow)}</div>
        </div>
      )}

      {settled.length > 0 && (
        <div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowSettled((prev) => !prev)}
          >
            {showSettled ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            Saldadas ({settled.length})
          </button>
          {showSettled && (
            <div className="auto-panel" style={{ marginTop: 6 }}>
              <div className="auto-list">{settled.map(renderRow)}</div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
