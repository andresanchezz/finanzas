import React, { useMemo } from 'react';
import {
  ArrowLeft,
  Check,
  Landmark,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useFeedback } from '../../context/FeedbackContext';
import { useFinance } from '../../context/FinanceContext';
import { formatDisplayDate, formatShortDate } from '../../lib/dates';
import { getDebtRemaining } from '../../lib/finance';
import { formatMoney, roundMoney } from '../../lib/format';
import type { Debt, DebtPayment } from '../../types/finance';

interface DebtDetailViewProps {
  debt: Debt;
  onBack: () => void;
  onEditDebt: (debt: Debt) => void;
  onAddPayment: (debt: Debt, prefillFull?: boolean) => void;
}

type DebtLedgerEntry =
  | { kind: 'payment'; date: string; createdAt: string; payment: DebtPayment }
  | { kind: 'origin'; date: string; createdAt: string };

export const DebtDetailView: React.FC<DebtDetailViewProps> = ({
  debt,
  onBack,
  onEditDebt,
  onAddPayment,
}) => {
  const { dataset, updateDebt, deleteTransaction } = useFinance();
  const { confirm } = useFeedback();

  const isOwedToMe = debt.direction === 'owed_to_me';
  const isUsd = debt.currency === 'USD';
  const isTemp = debt.id.startsWith('temp-');
  const remaining = getDebtRemaining(debt);
  const progressPct =
    debt.amount > 0
      ? Math.min(100, Math.round((debt.paidAmount / debt.amount) * 100))
      : 0;
  const headerColor = isOwedToMe ? '#1F6F54' : '#9E2A3B';

  const accountsById = useMemo(
    () => new Map(dataset.accounts.map((a) => [a.id, a])),
    [dataset.accounts],
  );
  const transactionsById = useMemo(
    () => new Map(dataset.transactions.map((t) => [t.id, t])),
    [dataset.transactions],
  );

  const groupedLedger = useMemo(() => {
    const entries: DebtLedgerEntry[] = [
      ...debt.paymentHistory.map((p) => ({
        kind: 'payment' as const,
        date: p.date || debt.date,
        createdAt: p.createdAt || '',
        payment: p,
      })),
      {
        kind: 'origin',
        date: debt.date,
        createdAt: debt.createdAt,
      },
    ];

    entries.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      if (a.kind !== b.kind) return a.kind === 'payment' ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });

    const groups: Array<{ date: string; items: DebtLedgerEntry[] }> = [];
    for (const item of entries) {
      const last = groups[groups.length - 1];
      if (last && last.date === item.date) {
        last.items.push(item);
      } else {
        groups.push({ date: item.date, items: [item] });
      }
    }
    return groups;
  }, [debt]);

  const handleDeletePayment = async (payment: DebtPayment) => {
    if (isTemp) return;
    const linkedTx = payment.linkedTransactionId
      ? transactionsById.get(payment.linkedTransactionId) ?? null
      : null;
    const liveAccountName = linkedTx
      ? accountsById.get(linkedTx.accountId)?.name ?? payment.linkedAccountName ?? 'tu cuenta'
      : payment.linkedAccountName;

    const ok = await confirm({
      title: 'Eliminar abono',
      description: linkedTx
        ? `Se quitará el abono de ${formatMoney(payment.amount, debt.currency)} de esta deuda y también se eliminará el movimiento en "${liveAccountName}".`
        : `Se quitará el abono de ${formatMoney(payment.amount, debt.currency)} y se recalculará el saldo pendiente.`,
      confirmLabel: 'Eliminar',
      tone: 'danger',
    });
    if (!ok) return;

    const nextHistory = debt.paymentHistory.filter((p) => p.id !== payment.id);
    const nextPaid = roundMoney(
      nextHistory.reduce((acc, p) => acc + p.amount, 0),
      debt.currency,
    );
    const stillSettled = nextPaid >= debt.amount - 0.005;

    await updateDebt(
      debt.id,
      {
        paidAmount: nextPaid,
        paymentHistory: nextHistory,
        settled: stillSettled,
        settledAt: stillSettled ? debt.settledAt : null,
      },
      linkedTx ? 'Abono y movimiento eliminados' : 'Abono eliminado',
    );

    if (linkedTx) {
      await deleteTransaction(linkedTx.id, { silent: true }).catch(() => {});
    }
  };

  const handleReopen = async () => {
    if (isTemp) return;
    const ok = await confirm({
      title: 'Volver a pendiente',
      description: `"${debt.person}" volverá a tus deudas pendientes.`,
      confirmLabel: 'Reactivar',
    });
    if (!ok) return;
    await updateDebt(debt.id, {
      settled: false,
      settledAt: null,
    });
  };

  const totalMovements = debt.paymentHistory.length + 1;

  return (
    <div className="view-enter">
      {/* Header */}
      <header className="top-header">
        <div className="row-gap" style={{ minWidth: 0 }}>
          <button
            type="button"
            className="btn-icon"
            aria-label="Volver a cuentas"
            onClick={onBack}
          >
            <ArrowLeft size={17} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="row-gap" style={{ gap: 6 }}>
              <h1
                className="page-title"
                style={{
                  fontSize: 18,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {debt.person}
              </h1>
              {isUsd && <span className="currency-badge">USD</span>}
            </div>
            <div className="text-muted" style={{ fontSize: 12 }}>
              {isOwedToMe ? 'Me deben' : 'Debo'}
              {debt.settled ? ' · Saldada' : ''}
            </div>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn-icon"
            aria-label="Editar deuda"
            disabled={isTemp}
            onClick={() => onEditDebt(debt)}
          >
            <Pencil size={15} />
          </button>
          {!debt.settled && remaining > 0 && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isTemp}
              onClick={() => onAddPayment(debt, false)}
            >
              <Plus size={15} />
              Abonar
            </button>
          )}
        </div>
      </header>

      {/* Full-color Debt Balance Header Card (like its own bank) */}
      <section
        className="ledger-box"
        style={{
          padding: 16,
          backgroundColor: headerColor,
          borderColor: 'rgba(0,0,0,0.08)',
          color: '#FFFFFF',
        }}
      >
        <div
          className="portfolio-net-label"
          style={{ color: 'rgba(255,255,255,0.82)' }}
        >
          {debt.settled ? 'Deuda saldada' : 'Saldo pendiente'}
        </div>
        <div className="portfolio-net-value amount" style={{ color: '#FFFFFF' }}>
          {formatMoney(debt.settled ? 0 : remaining, debt.currency)}
        </div>

        <div
          style={{
            fontSize: 13,
            marginTop: 7,
            color: 'rgba(255,255,255,0.9)',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          <div className="mono">{formatShortDate(debt.date)}</div>
          {debt.note.trim() && <div>{debt.note.trim()}</div>}
        </div>
      </section>

      {/* 1-datum-per-row breakdown */}
      <section className="kv-list" aria-label="Resumen de la deuda">
        <div className="kv-row">
          <span className="kv-label">Total deuda</span>
          <div className="kv-value-col">
            <div className="kv-value amount">
              {formatMoney(debt.amount, debt.currency)}
            </div>
          </div>
        </div>

        <div className="kv-row">
          <span className="kv-label">Abonado</span>
          <div className="kv-value-col">
            <div className="kv-value amount text-income">
              {formatMoney(debt.paidAmount, debt.currency)}
            </div>
            {debt.paidAmount > 0 && !debt.settled && (
              <div className="kv-sub text-muted mono">{progressPct}% pagado</div>
            )}
          </div>
        </div>

        <div className="kv-row">
          <span className="kv-label">Pendiente</span>
          <div className="kv-value-col">
            <div
              className={`kv-value amount ${
                !debt.settled && remaining > 0
                  ? isOwedToMe
                    ? 'text-income'
                    : 'text-expense'
                  : ''
              }`}
            >
              {formatMoney(debt.settled ? 0 : remaining, debt.currency)}
            </div>
          </div>
        </div>
      </section>

      {/* Quick full-settlement or reopen action */}
      {!debt.settled && remaining > 0 && (
        <button
          type="button"
          className="btn btn-secondary btn-full"
          disabled={isTemp}
          onClick={() => onAddPayment(debt, true)}
        >
          <Check size={15} />
          Saldar deuda total
        </button>
      )}

      {debt.settled && remaining > 0 && (
        <button
          type="button"
          className="btn btn-secondary btn-full"
          disabled={isTemp}
          onClick={handleReopen}
        >
          <RotateCcw size={15} />
          Volver a pendiente
        </button>
      )}

      {/* Bank-like Movements Ledger */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-label">
          <span>Movimientos</span>
          <span className="count-tag">{totalMovements}</span>
        </div>

        {groupedLedger.map((group) => (
          <div key={group.date} className="tx-date-group">
            <div className="tx-date-heading">
              <span>{formatDisplayDate(group.date)}</span>
            </div>
            <div className="tx-list">
              {group.items.map((entry) => {
                if (entry.kind === 'origin') {
                  return (
                    <div key="origin" className="tx-row">
                      <span
                        className="tx-dot"
                        style={{ backgroundColor: 'var(--ink-muted)' }}
                      />
                      <div className="tx-main">
                        <div className="tx-title">Deuda inicial</div>
                        <div className="tx-meta">
                          {isOwedToMe ? 'Me deben' : 'Debo'}
                          {debt.note.trim() ? ` · ${debt.note.trim()}` : ''}
                        </div>
                      </div>
                      <div className="tx-right">
                        <div className="tx-amount amount">
                          {formatMoney(debt.amount, debt.currency)}
                        </div>
                        <div className="tx-sub-amount">Solo en deuda</div>
                      </div>
                    </div>
                  );
                }

                const p = entry.payment;
                const linkedTx = p.linkedTransactionId
                  ? transactionsById.get(p.linkedTransactionId) ?? null
                  : null;
                const linkedAccName = linkedTx
                  ? accountsById.get(linkedTx.accountId)?.name ??
                    p.linkedAccountName ??
                    'Cuenta'
                  : p.linkedAccountName;

                return (
                  <div key={p.id} className="tx-row">
                    <span
                      className="tx-dot"
                      style={{
                        backgroundColor: isOwedToMe
                          ? 'var(--income)'
                          : 'var(--expense)',
                      }}
                    />
                    <div className="tx-main">
                      <div className="tx-title">
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.note.trim() || 'Abono'}
                        </span>
                      </div>
                      <div
                        className="tx-meta"
                        style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                      >
                        {p.linkedTransactionId ? (
                          linkedTx ? (
                            <>
                              <Landmark size={11} style={{ flexShrink: 0 }} />
                              <span>En {linkedAccName}</span>
                            </>
                          ) : (
                            <span>Movimiento bancario eliminado</span>
                          )
                        ) : (
                          <span>Solo en deuda</span>
                        )}
                      </div>
                    </div>

                    <div className="row-gap" style={{ gap: 6, flexShrink: 0 }}>
                      <div className="tx-right">
                        <div
                          className={`tx-amount amount ${
                            isOwedToMe ? 'text-income' : 'text-expense'
                          }`}
                        >
                          {isOwedToMe ? '+' : '-'}
                          {formatMoney(p.amount, debt.currency)}
                        </div>
                        <div className="tx-sub-amount">
                          {isOwedToMe ? 'Abono recibido' : 'Abono pagado'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn-icon"
                        style={{
                          width: 32,
                          height: 32,
                          border: 'none',
                          color: 'var(--ink-muted)',
                        }}
                        aria-label="Eliminar abono"
                        disabled={isTemp}
                        onClick={() => void handleDeletePayment(p)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
};
