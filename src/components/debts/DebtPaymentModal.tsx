import React, { useEffect, useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { todayIso } from '../../lib/dates';
import { getDebtRemaining } from '../../lib/finance';
import {
  formatInputInitial,
  formatMoney,
  formatTypingCop,
  formatTypingUsd,
  parseAmountInput,
  roundMoney,
} from '../../lib/format';
import type { Debt, DebtPayment } from '../../types/finance';
import { AlertBanner } from '../ui/AlertBanner';
import { SheetModal } from '../ui/SheetModal';

interface DebtPaymentModalProps {
  open: boolean;
  debt: Debt | null;
  onClose: () => void;
}

function newPaymentId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pay-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export const DebtPaymentModal: React.FC<DebtPaymentModalProps> = ({
  open,
  debt,
  onClose,
}) => {
  const { updateDebt } = useFinance();

  const [amountRaw, setAmountRaw] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAmountRaw('');
    setNote('');
    setDate(todayIso());
    setError(null);
    setSaving(false);
  }, [open, debt?.id]);

  if (!debt) return null;

  const remaining = getDebtRemaining(debt);
  const isUsd = debt.currency === 'USD';
  const parsedAmount = parseAmountInput(amountRaw, isUsd);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (parsedAmount <= 0) {
      setError('Ingresa un monto mayor a cero.');
      return;
    }
    if (parsedAmount > remaining + 0.001) {
      setError(
        `El abono no puede superar el saldo pendiente (${formatMoney(remaining, debt.currency)}).`,
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Selecciona una fecha válida.');
      return;
    }

    const paymentAmount = roundMoney(Math.min(parsedAmount, remaining), debt.currency);
    const payment: DebtPayment = {
      id: newPaymentId(),
      amount: paymentAmount,
      date,
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [payment, ...debt.paymentHistory];
    const nextPaid = roundMoney(debt.paidAmount + paymentAmount, debt.currency);
    const isFullySettled = nextPaid >= debt.amount - 0.005;

    setSaving(true);
    try {
      await updateDebt(
        debt.id,
        {
          paidAmount: isFullySettled ? debt.amount : nextPaid,
          paymentHistory: nextHistory,
          settled: isFullySettled,
          settledAt: isFullySettled ? new Date().toISOString() : null,
        },
        isFullySettled
          ? 'Deuda saldada por completo'
          : `Abono de ${formatMoney(paymentAmount, debt.currency)} registrado`,
      );
      onClose();
    } catch {
      // Optimistic context handles error toast
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetModal
      open={open}
      title={`Abonar · ${debt.person}`}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form="debt-payment-form"
          className="btn btn-primary btn-full"
          disabled={saving || remaining <= 0}
        >
          {saving ? 'Guardando...' : 'Registrar abono'}
        </button>
      }
    >
      <form
        id="debt-payment-form"
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 13 }}
      >
        {/* 1-datum-per-row current debt breakdown */}
        <div className="kv-list">
          <div className="kv-row" style={{ padding: '9px 12px' }}>
            <span className="kv-label">Total deuda</span>
            <span className="kv-value amount" style={{ fontSize: 15 }}>
              {formatMoney(debt.amount, debt.currency)}
            </span>
          </div>
          {debt.paidAmount > 0 && (
            <div className="kv-row" style={{ padding: '9px 12px' }}>
              <span className="kv-label">Ya abonado</span>
              <span className="kv-value amount text-income" style={{ fontSize: 15 }}>
                {formatMoney(debt.paidAmount, debt.currency)}
              </span>
            </div>
          )}
          <div className="kv-row" style={{ padding: '10px 12px' }}>
            <span className="kv-label">Pendiente</span>
            <span
              className={`kv-value amount ${
                debt.direction === 'owed_to_me' ? 'text-income' : 'text-expense'
              }`}
              style={{ fontSize: 16 }}
            >
              {formatMoney(remaining, debt.currency)}
            </span>
          </div>
        </div>

        <div className="field">
          <div className="field-label">
            <span>Monto del abono ({debt.currency}) *</span>
            <button
              type="button"
              className="chip"
              style={{ padding: '3px 9px', fontSize: 11.5 }}
              onClick={() => setAmountRaw(formatInputInitial(remaining, debt.currency))}
            >
              Saldar todo
            </button>
          </div>
          <div className="amount-input-box">
            <span className="amount-prefix">{isUsd ? 'US$' : '$'}</span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              maxLength={isUsd ? 12 : 18}
              className="amount-big-input"
              placeholder={isUsd ? '0.00' : '0'}
              value={amountRaw}
              onChange={(e) =>
                setAmountRaw(
                  isUsd
                    ? formatTypingUsd(e.target.value)
                    : formatTypingCop(e.target.value),
                )
              }
              autoFocus
            />
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="pay-note">
            Nota breve
          </label>
          <input
            id="pay-note"
            type="text"
            className="input"
            placeholder="Ej. Transferencia Nequi, efectivo"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="pay-date">
            Fecha *
          </label>
          <input
            id="pay-date"
            type="date"
            className="input mono"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>

        {error && <AlertBanner tone="error">{error}</AlertBanner>}
      </form>
    </SheetModal>
  );
};
