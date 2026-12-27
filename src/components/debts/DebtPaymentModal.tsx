import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { ToggleRow } from '../ui/Controls';
import { SheetModal } from '../ui/SheetModal';

interface DebtPaymentModalProps {
  open: boolean;
  debt: Debt | null;
  prefillFull?: boolean;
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
  prefillFull = false,
  onClose,
}) => {
  const { dataset, updateDebt, createTransaction, deleteTransaction } = useFinance();

  const [amountRaw, setAmountRaw] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayIso());

  // Opt-in toggle: defaults strictly to NO (false)
  const [syncToAccount, setSyncToAccount] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [subcategoryId, setSubcategoryId] = useState<string | null>(null);
  const [rateRaw, setRateRaw] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const initializedForKeyRef = useRef<string | null>(null);

  const matchingAccounts = useMemo(() => {
    if (!debt) return [];
    return dataset.accounts
      .filter((a) => !a.archived && a.currency === debt.currency)
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'bank' ? -1 : 1;
        return a.sortOrder - b.sortOrder;
      });
  }, [dataset.accounts, debt]);

  const txType = debt?.direction === 'owed_to_me' ? 'income' : 'expense';

  const availableCategories = useMemo(() => {
    return dataset.categories
      .filter((c) => c.type === txType && !c.archived)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [dataset.categories, txType]);

  const availableSubcategories = useMemo(() => {
    if (!categoryId) return [];
    return dataset.subcategories.filter(
      (s) => s.categoryId === categoryId && !s.archived,
    );
  }, [dataset.subcategories, categoryId]);

  useEffect(() => {
    if (!open || !debt) {
      initializedForKeyRef.current = null;
      return;
    }

    const sessionKey = `${debt.id}|${prefillFull ? 'full' : 'partial'}`;
    if (initializedForKeyRef.current === sessionKey) return;
    initializedForKeyRef.current = sessionKey;

    const rem = getDebtRemaining(debt);
    setAmountRaw(prefillFull && rem > 0 ? formatInputInitial(rem, debt.currency) : '');
    setNote('');
    setDate(todayIso());
    setSyncToAccount(false);
    setAccountId(matchingAccounts[0]?.id ?? '');
    setCategoryId(null);
    setSubcategoryId(null);
    setRateRaw('');
    setError(null);
    setSaving(false);
  }, [open, debt, prefillFull, matchingAccounts]);

  if (!debt) return null;

  const remaining = getDebtRemaining(debt);
  const isUsd = debt.currency === 'USD';
  const parsedAmount = parseAmountInput(amountRaw, isUsd);
  const parsedRate = parseAmountInput(rateRaw, false);
  const selectedAccount =
    matchingAccounts.find((a) => a.id === accountId) ?? null;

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

    if (syncToAccount) {
      if (!selectedAccount) {
        setError(`No tienes una cuenta activa en ${debt.currency} seleccionada.`);
        return;
      }
      if (isUsd && parsedRate <= 0) {
        setError('Ingresa la tasa actual del dólar (COP).');
        return;
      }
      if (!categoryId) {
        setError('Selecciona una categoría para el movimiento.');
        return;
      }
    }

    const paymentAmount = roundMoney(Math.min(parsedAmount, remaining), debt.currency);
    const nextPaid = roundMoney(debt.paidAmount + paymentAmount, debt.currency);
    const isFullySettled = nextPaid >= debt.amount - 0.005;

    setSaving(true);
    let createdTxId: string | null = null;

    try {
      if (syncToAccount && selectedAccount) {
        const trimmedNote = note.trim();
        const prefix = isFullySettled ? 'Pago deuda' : 'Abono';
        const suffix = trimmedNote || debt.note.trim();
        const description = suffix
          ? `${prefix} ${debt.person} · ${suffix}`
          : `${prefix} ${debt.person}`;

        const createdTx = await createTransaction(
          {
            type: txType,
            accountId: selectedAccount.id,
            destinationAccountId: null,
            categoryId,
            subcategoryId,
            description,
            date,
            currency: debt.currency,
            amount: paymentAmount,
            exchangeRate: isUsd ? parsedRate : null,
            originalUsdAmount: null,
            amountCop: isUsd
              ? roundMoney(paymentAmount * parsedRate, 'COP')
              : paymentAmount,
            destinationAmount: null,
            recurringRuleId: null,
            scheduledDate: null,
            isAutomatic: false,
          },
          { silent: true },
        );
        createdTxId = createdTx.id;
      }

      const payment: DebtPayment = {
        id: newPaymentId(),
        amount: paymentAmount,
        date,
        note: note.trim(),
        createdAt: new Date().toISOString(),
        linkedTransactionId: createdTxId,
        linkedAccountId: syncToAccount && selectedAccount ? selectedAccount.id : null,
        linkedAccountName: syncToAccount && selectedAccount ? selectedAccount.name : null,
      };

      const nextHistory = [payment, ...debt.paymentHistory];

      const toastMessage =
        syncToAccount && selectedAccount
          ? isFullySettled
            ? `Deuda saldada y registrada en ${selectedAccount.name}`
            : `Abono registrado en ${selectedAccount.name}`
          : isFullySettled
            ? 'Deuda saldada por completo'
            : `Abono de ${formatMoney(paymentAmount, debt.currency)} registrado`;

      await updateDebt(
        debt.id,
        {
          paidAmount: isFullySettled ? debt.amount : nextPaid,
          paymentHistory: nextHistory,
          settled: isFullySettled,
          settledAt: isFullySettled ? new Date().toISOString() : null,
        },
        toastMessage,
      );
      onClose();
    } catch {
      if (createdTxId) {
        await deleteTransaction(createdTxId, { silent: true }).catch(() => {});
      }
    } finally {
      setSaving(false);
    }
  };

  const isWillSettle = parsedAmount > 0 && debt.paidAmount + parsedAmount >= debt.amount - 0.005;

  return (
    <SheetModal
      open={open}
      title={prefillFull ? `Saldar deuda · ${debt.person}` : `Abonar · ${debt.person}`}
      onClose={onClose}
      footer={
        <button
          type="submit"
          form="debt-payment-form"
          className="btn btn-primary btn-full"
          disabled={
            saving ||
            remaining <= 0 ||
            (syncToAccount && matchingAccounts.length === 0)
          }
        >
          {saving
            ? 'Guardando...'
            : isWillSettle
              ? 'Saldar deuda'
              : 'Registrar abono'}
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
              autoFocus={!prefillFull}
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
            placeholder={
              prefillFull
                ? 'Ej. Pago final, transferencia Nequi'
                : 'Ej. Transferencia Nequi, efectivo'
            }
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

        {/* Opt-in bank movement sync (defaults strictly to NO) */}
        <ToggleRow
          title="Agregar como movimiento en el saldo"
          description={
            syncToAccount
              ? debt.direction === 'owed_to_me'
                ? 'Se sumará como ingreso en la cuenta elegida.'
                : 'Se restará como gasto en la cuenta elegida.'
              : 'No afecta bancos ni tarjetas; queda solo en esta deuda.'
          }
          checked={syncToAccount}
          onChange={(checked) => {
            setSyncToAccount(checked);
            setError(null);
            if (checked && !accountId && matchingAccounts[0]) {
              setAccountId(matchingAccounts[0].id);
            }
          }}
        />

        {syncToAccount && (
          <div
            className="ledger-box"
            style={{
              padding: 12,
              background: 'var(--surface-alt)',
              display: 'flex',
              flexDirection: 'column',
              gap: 11,
            }}
          >
            {matchingAccounts.length === 0 ? (
              <AlertBanner tone="warn">
                No tienes cuentas activas en {debt.currency}.
              </AlertBanner>
            ) : (
              <>
                <div className="field">
                  <label className="field-label" htmlFor="pay-account">
                    Cuenta *
                  </label>
                  <select
                    id="pay-account"
                    className="select"
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                  >
                    {matchingAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.type === 'credit_card' ? 'Tarjeta' : 'Banco'} ·{' '}
                        {acc.currency})
                      </option>
                    ))}
                  </select>
                </div>

                {isUsd && (
                  <>
                    <div className="field">
                      <label className="field-label" htmlFor="pay-usd-rate">
                        Tasa del dólar (COP) *
                      </label>
                      <input
                        id="pay-usd-rate"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={12}
                        className="input mono"
                        placeholder="4.200"
                        value={rateRaw}
                        onChange={(e) =>
                          setRateRaw(formatTypingCop(e.target.value, 7))
                        }
                        required
                      />
                    </div>
                    {parsedAmount > 0 && parsedRate > 0 && (
                      <div className="row-between" style={{ fontSize: 13.5 }}>
                        <span className="text-secondary">Equivalente en COP:</span>
                        <strong className="mono">
                          {formatMoney(roundMoney(parsedAmount * parsedRate, 'COP'), 'COP')}
                        </strong>
                      </div>
                    )}
                  </>
                )}

                <div className="field">
                  <span className="field-label">
                    Categoría ({txType === 'income' ? 'Ingreso' : 'Gasto'}) *
                  </span>
                  {availableCategories.length === 0 ? (
                    <AlertBanner tone="warn">
                      Crea una categoría de {txType === 'income' ? 'ingreso' : 'gasto'} primero.
                    </AlertBanner>
                  ) : (
                    <div className="chips-wrap">
                      {availableCategories.map((cat) => {
                        const selected = categoryId === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            className={`chip ${selected ? 'selected' : ''}`}
                            onClick={() => {
                              setCategoryId(cat.id);
                              setSubcategoryId(null);
                            }}
                          >
                            <span
                              className="chip-dot"
                              style={{ backgroundColor: cat.color }}
                            />
                            {cat.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {availableSubcategories.length > 0 && (
                  <div className="field">
                    <span className="field-label">Subcategoría</span>
                    <div className="chips-wrap">
                      {availableSubcategories.map((sub) => {
                        const selected = subcategoryId === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            className={`chip ${selected ? 'selected' : ''}`}
                            onClick={() =>
                              setSubcategoryId(selected ? null : sub.id)
                            }
                          >
                            {sub.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {error && <AlertBanner tone="error">{error}</AlertBanner>}
      </form>
    </SheetModal>
  );
};
