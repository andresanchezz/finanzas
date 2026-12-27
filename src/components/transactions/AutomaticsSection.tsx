import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Repeat } from 'lucide-react';
import { formatShortDate } from '../../lib/dates';
import { formatMoney } from '../../lib/format';
import { formatRecurrenceLabel } from '../../lib/recurring';
import type { Account, RecurringRule } from '../../types/finance';

interface AutomaticsSectionProps {
  rules: RecurringRule[];
  accountsById: Map<string, Account>;
  /** Optional account filter (used inside AccountDetailView) */
  accountId?: string;
  onAdd: () => void;
  onSelectRule: (rule: RecurringRule) => void;
}

export const AutomaticsSection: React.FC<AutomaticsSectionProps> = ({
  rules,
  accountsById,
  accountId,
  onAdd,
  onSelectRule,
}) => {
  const [expanded, setExpanded] = useState(false);

  const visibleRules = rules.filter((r) => {
    const src = accountsById.get(r.accountId);
    if (!src || src.archived) return false;
    if (r.type === 'transfer' && r.destinationAccountId) {
      const dst = accountsById.get(r.destinationAccountId);
      if (!dst || dst.archived) return false;
    }
    if (accountId) {
      return r.accountId === accountId || r.destinationAccountId === accountId;
    }
    return true;
  });

  // On account detail view, hide the section completely if this account has no automatic rules
  if (accountId && visibleRules.length === 0) {
    return null;
  }

  const MAX_COLLAPSED = 3;
  const hasMore = visibleRules.length > MAX_COLLAPSED;
  const shownRules =
    expanded || !hasMore ? visibleRules : visibleRules.slice(0, MAX_COLLAPSED);

  return (
    <section className="auto-panel" aria-label="Movimientos automáticos">
      <div className="auto-panel-header">
        <div className="section-label">
          <Repeat size={13} />
          <span>Automáticos</span>
          <span className="count-tag">{visibleRules.length}</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ height: 28, padding: '0 8px' }}
          onClick={onAdd}
        >
          <Plus size={14} />
          Agregar
        </button>
      </div>

      {visibleRules.length === 0 ? (
        <div className="auto-empty">
          <span>Sin automáticos</span>
        </div>
      ) : (
        <div className="auto-list">
          {shownRules.map((rule) => {
            const src = accountsById.get(rule.accountId);
            const dst = rule.destinationAccountId
              ? accountsById.get(rule.destinationAccountId)
              : undefined;

            const sign =
              rule.type === 'income' ? '+' : rule.type === 'expense' ? '-' : '';
            const amountClass =
              rule.type === 'income'
                ? 'text-income'
                : rule.type === 'expense'
                  ? 'text-expense'
                  : 'text-transfer';

            const accountText =
              rule.type === 'transfer'
                ? `${src?.name ?? '?'} → ${dst?.name ?? '?'}`
                : src?.name ?? 'Cuenta';

            return (
              <button
                key={rule.id}
                type="button"
                className={`auto-row ${rule.active ? '' : 'is-paused'}`}
                onClick={() => onSelectRule(rule)}
              >
                <div className="auto-row-main">
                  <div className="auto-row-title">
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {rule.description}
                    </span>
                    {!rule.active && <span className="auto-badge">Pausado</span>}
                  </div>
                  <div className="auto-row-meta">
                    <span>{formatRecurrenceLabel(rule)}</span>
                    <span>·</span>
                    <span>Próx: {formatShortDate(rule.nextRunDate)}</span>
                    {!accountId && (
                      <>
                        <span>·</span>
                        <span>{accountText}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="tx-right">
                  <div className={`tx-amount amount ${amountClass}`}>
                    {sign}
                    {formatMoney(rule.amount, rule.currency)}
                  </div>
                </div>
              </button>
            );
          })}

          {hasMore && (
            <button
              type="button"
              className="auto-row"
              style={{
                justifyContent: 'center',
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--ink-secondary)',
                padding: '8px 12px',
              }}
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? (
                <>
                  <ChevronUp size={14} /> Ver menos
                </>
              ) : (
                <>
                  <ChevronDown size={14} /> Ver todos ({visibleRules.length})
                </>
              )}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
