import React, { useEffect, useState } from 'react';
import { Archive, RotateCcw } from 'lucide-react';
import { useFeedback } from '../../context/FeedbackContext';
import { useFinance } from '../../context/FinanceContext';
import { ACCOUNT_COLORS } from '../../data/defaults';
import {
  formatInputInitial,
  formatMoney,
  formatTypingCop,
  formatTypingUsd,
  parseAmountInput,
  roundMoney,
} from '../../lib/format';
import type { Account, AccountType, Currency } from '../../types/finance';
import { AlertBanner } from '../ui/AlertBanner';
import { ColorPicker, SegmentedControl } from '../ui/Controls';
import { SheetModal } from '../ui/SheetModal';

interface AccountFormModalProps {
  open: boolean;
  editingAccount: Account | null;
  defaultType?: AccountType;
  onClose: () => void;
  onArchived?: () => void;
}

export const AccountFormModal: React.FC<AccountFormModalProps> = ({
  open,
  editingAccount,
  defaultType = 'bank',
  onClose,
  onArchived,
}) => {
  const { dataset, createAccount, updateAccount } = useFinance();
  const { confirm } = useFeedback();

  const [type, setType] = useState<AccountType>(defaultType);
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState<Currency>('COP');
  const [initialRaw, setInitialRaw] = useState('');
  const [initialRateRaw, setInitialRateRaw] = useState('');
  const [color, setColor] = useState(ACCOUNT_COLORS[0]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const hasTransactions = editingAccount
    ? dataset.transactions.some(
        (t) =>
          t.accountId === editingAccount.id ||
          t.destinationAccountId === editingAccount.id,
      )
    : false;

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);

    if (editingAccount) {
      setType(editingAccount.type);
      setName(editingAccount.name);
      setCurrency(editingAccount.currency);
      const shownInitial =
        editingAccount.type === 'credit_card'
          ? Math.abs(editingAccount.initialBalance)
          : editingAccount.initialBalance;
      setInitialRaw(formatInputInitial(shownInitial, editingAccount.currency));
      setInitialRateRaw(
        editingAccount.initialExchangeRate
          ? formatInputInitial(editingAccount.initialExchangeRate, 'COP')
          : '',
      );
      setColor(editingAccount.color);
    } else {
      setType(defaultType);
      setName('');
      setCurrency('COP');
      setInitialRaw('');
      setInitialRateRaw('');
      const usedIdx = dataset.accounts.length % ACCOUNT_COLORS.length;
      setColor(ACCOUNT_COLORS[usedIdx]);
    }
  }, [open, editingAccount, defaultType, dataset.accounts.length]);

  const parsedInitial = parseAmountInput(initialRaw, currency === 'USD');
  const parsedRate = parseAmountInput(initialRateRaw, false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Escribe un nombre para la cuenta.');
      return;
    }

    const effectiveType =
      hasTransactions && editingAccount ? editingAccount.type : type;
    const effectiveCurrency =
      hasTransactions && editingAccount ? editingAccount.currency : currency;

    const normalized = trimmedName.toLowerCase();
    const duplicate = dataset.accounts.some(
      (a) =>
        !a.archived &&
        a.id !== editingAccount?.id &&
        a.type === effectiveType &&
        a.name.trim().toLowerCase() === normalized,
    );
    if (duplicate) {
      setError('Ya existe una cuenta activa con ese nombre.');
      return;
    }

    if (effectiveCurrency === 'USD' && parsedInitial > 0 && parsedRate <= 0) {
      setError('Ingresa la tasa del dólar en este momento (COP por 1 USD).');
      return;
    }

    const initialBalance =
      effectiveType === 'credit_card'
        ? parsedInitial > 0
          ? -parsedInitial
          : 0
        : parsedInitial;
    const initialExchangeRate =
      effectiveCurrency === 'USD' && parsedInitial > 0 && parsedRate > 0
        ? parsedRate
        : null;

    setSaving(true);
    try {
      if (editingAccount) {
        await updateAccount(editingAccount.id, {
          name: trimmedName,
          type: effectiveType,
          currency: effectiveCurrency,
          color,
          initialBalance,
          initialExchangeRate,
        });
      } else {
        await createAccount({
          name: trimmedName,
          type: effectiveType,
          currency: effectiveCurrency,
          color,
          initialBalance,
          initialExchangeRate,
          sortOrder: dataset.accounts.length,
          archived: false,
        });
      }
      onClose();
    } catch {
      // Optimistic context handles error toast
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!editingAccount) return;
    const willArchive = !editingAccount.archived;
    const ok = await confirm({
      title: willArchive ? 'Archivar cuenta' : 'Restaurar cuenta',
      description: willArchive
        ? 'La cuenta dejará de mostrarse en tu lista principal, pero todo su historial se conservará intacto.'
        : 'La cuenta volverá a mostrarse en tu lista principal y en los totales.',
      confirmLabel: willArchive ? 'Archivar' : 'Restaurar',
      tone: willArchive ? 'danger' : 'primary',
    });
    if (!ok) return;
    await updateAccount(editingAccount.id, { archived: willArchive });
    onClose();
    if (willArchive && onArchived) onArchived();
  };

  return (
    <SheetModal
      open={open}
      title={editingAccount ? 'Editar cuenta' : 'Nueva cuenta'}
      onClose={onClose}
      footer={
        <>
          {editingAccount && (
            <button
              type="button"
              className={`btn ${editingAccount.archived ? 'btn-secondary' : 'btn-danger'}`}
              onClick={handleArchiveToggle}
            >
              {editingAccount.archived ? <RotateCcw size={15} /> : <Archive size={15} />}
              {editingAccount.archived ? 'Restaurar' : 'Archivar'}
            </button>
          )}
          <button
            type="submit"
            form="account-form"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={saving}
          >
            {saving ? 'Guardando...' : editingAccount ? 'Guardar cambios' : 'Crear cuenta'}
          </button>
        </>
      }
    >
      <form
        id="account-form"
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 13 }}
      >
        <div className="field">
          <span className="field-label">
            <span>Tipo</span>
            {hasTransactions && (
              <span className="text-muted" style={{ fontWeight: 400 }}>
                Bloqueado por historial
              </span>
            )}
          </span>
          <div
            style={{
              opacity: hasTransactions ? 0.55 : 1,
              pointerEvents: hasTransactions ? 'none' : 'auto',
            }}
          >
            <SegmentedControl
              value={type}
              onChange={setType}
              options={[
                { value: 'bank', label: 'Banco' },
                { value: 'credit_card', label: 'Tarjeta de crédito' },
              ]}
            />
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="acc-name">
            Nombre
          </label>
          <input
            id="acc-name"
            type="text"
            className="input"
            placeholder={
              type === 'credit_card'
                ? 'Ej. Visa Bancolombia, Nu'
                : 'Ej. Bancolombia, Nequi, DollarApp'
            }
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>

        <div className="field">
          <span className="field-label">
            <span>Moneda</span>
            {hasTransactions && (
              <span className="text-muted" style={{ fontWeight: 400 }}>
                Bloqueada por historial
              </span>
            )}
          </span>
          <div
            style={{
              opacity: hasTransactions ? 0.55 : 1,
              pointerEvents: hasTransactions ? 'none' : 'auto',
            }}
          >
            <SegmentedControl
              value={currency}
              onChange={(next) => {
                setCurrency(next);
                setInitialRaw('');
                setInitialRateRaw('');
              }}
              options={[
                { value: 'COP', label: 'COP (Pesos)' },
                { value: 'USD', label: 'USD (Dólares)' },
              ]}
            />
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="acc-initial">
            {type === 'credit_card'
              ? `Deuda inicial actual (${currency}) — opcional`
              : `Saldo inicial (${currency})`}
          </label>
          <input
            id="acc-initial"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            spellCheck={false}
            maxLength={currency === 'USD' ? 12 : 18}
            className="input mono"
            placeholder={currency === 'USD' ? '0.00' : '0'}
            value={initialRaw}
            onChange={(e) =>
              setInitialRaw(
                currency === 'USD'
                  ? formatTypingUsd(e.target.value)
                  : formatTypingCop(e.target.value),
              )
            }
          />
        </div>

        {/* Prompt for exchange rate when creating/editing a USD account with initial balance */}
        {currency === 'USD' && parsedInitial > 0 && (
          <div
            className="ledger-box"
            style={{
              padding: 11,
              background: 'var(--surface-alt)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div className="field">
              <label className="field-label" htmlFor="acc-usd-rate">
                <span>Tasa del dólar en este momento (COP) *</span>
              </label>
              <input
                id="acc-usd-rate"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                maxLength={12}
                className="input mono"
                placeholder="4.200"
                value={initialRateRaw}
                onChange={(e) => setInitialRateRaw(formatTypingCop(e.target.value, 7))}
                required
              />
            </div>

            {parsedInitial > 0 && parsedRate > 0 && (
              <div className="row-between" style={{ fontSize: 13 }}>
                <span className="text-secondary">Equivalente inicial en COP:</span>
                <strong className="mono">
                  {formatMoney(roundMoney(parsedInitial * parsedRate, 'COP'), 'COP')}
                </strong>
              </div>
            )}
          </div>
        )}

        <div className="field">
          <span className="field-label">Color</span>
          <ColorPicker colors={ACCOUNT_COLORS} value={color} onChange={setColor} />
        </div>

        {error && <AlertBanner tone="error">{error}</AlertBanner>}
      </form>
    </SheetModal>
  );
};
