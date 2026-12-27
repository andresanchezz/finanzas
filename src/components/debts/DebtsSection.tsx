import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Handshake,
  Plus,
} from 'lucide-react';
import { useFeedback } from '../../context/FeedbackContext';
import { useFinance } from '../../context/FinanceContext';
import { formatShortDate } from '../../lib/dates';
import { computeDebtsSummary } from '../../lib/finance';
import { formatMoney } from '../../lib/format';
import type { Debt } from '../../types/finance';

interface DebtsSectionProps {
  onAdd: () => void;
  onSelectDebt: (debt: Debt) => void;
}

export const DebtsSection: React.FC<DebtsSectionProps> = ({
  onAdd,
  onSelectDebt,
}) => {
  const { dataset, updateDebt } = useFinance();
  const { confirm } = useFeedback();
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

  const handleQuickSettle = async (e: React.MouseEvent, debt: Debt) => {
    e.stopPropagation();
    if (debt.id.startsWith('temp-')) return;
    const ok = await confirm({
      title: 'Marcar como saldada',
      description: `"${debt.person}" (${formatMoney(debt.amount, debt.currency)}) se marcará como saldada. No altera el saldo de tus bancos.`,
      confirmLabel: 'Saldar',
    });
    if (!ok) return;
    await updateDebt(debt.id, {
      settled: true,
      settledAt: new Date().toISOString(),
    });
  };

  const renderRow = (debt: Debt) => {
    const isOwedToMe = debt.direction === 'owed_to_me';
    const metaParts: string[] = [isOwedToMe ? 'Me deben' : 'Debo'];
    if (debt.note.trim()) metaParts.push(debt.note.trim());
    metaParts.push(formatShortDate(debt.date));

    return (
      <div
        key={debt.id}
        className={`auto-row ${debt.settled ? 'is-paused' : ''}`}
        style={{ padding: 0, alignItems: 'stretch' }}
      >
        <button
          type="button"
          onClick={() => onSelectDebt(debt)}
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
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
            </div>
            <div className="auto-row-meta">{metaParts.join(' · ')}</div>
          </div>

          <div className="tx-right">
            <div
              className={`tx-amount amount ${
                isOwedToMe ? 'text-income' : 'text-expense'
              }`}
            >
              {isOwedToMe ? '+' : '-'}
              {formatMoney(debt.amount, debt.currency)}
            </div>
          </div>
        </button>

        {!debt.settled && (
          <button
            type="button"
            disabled={debt.id.startsWith('temp-')}
            aria-label={`Marcar ${debt.person} como saldada`}
            title="Marcar como saldada"
            onClick={(e) => void handleQuickSettle(e, debt)}
            style={{
              width: 44,
              minHeight: 44,
              flexShrink: 0,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderLeft: '1px solid var(--border)',
              color: 'var(--ink-secondary)',
            }}
          >
            <Check size={16} />
          </button>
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

      {/* Separate 1-datum-per-row pending totals (COP and USD apart, never mixed with bank balances) */}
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
