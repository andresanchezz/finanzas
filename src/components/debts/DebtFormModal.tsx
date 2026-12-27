import React, { useEffect, useState } from 'react';
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useFeedback } from '../../context/FeedbackContext';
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
import type { Currency, Debt, DebtDirection } from '../../types/finance';
import { AlertBanner } from '../ui/AlertBanner';
import { SegmentedControl } from '../ui/Controls';
import { SheetModal } from '../ui/SheetModal';

interface DebtFormModalProps {
  open: boolean;
  editingDebt: Debt | null;
  onClose: () => void;
  onOpenPayment?: (debt: Debt, prefillFull?: boolean) => void;
  onDeleted?: () => void;
}

export const DebtFormModal: React.FC<DebtFormModalProps> = ({
  open,
  editingDebt,
  onClose,
  onOpenPayment,
  onDeleted,
}) => {
  const { dataset, createDebt, updateDebt, deleteDebt } = useFinance();
  const { confirm } = useFeedback();

  const liveDebt = editingDebt
    ? dataset.debts.find((d) => d.id === editingDebt.id) ?? editingDebt
    : null;

  const [direction, setDirection] = useState<DebtDirection>('owed_to_me');
  const [currency, setCurrency] = useState<Currency>('COP');
  const [amountRaw, setAmountRaw] = useState('');
  const [person, setPerson] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const hasPayments = Boolean(
    liveDebt && (liveDebt.paidAmount > 0 || liveDebt.paymentHistory.length > 0),
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);

    if (editingDebt) {
      setDirection(editingDebt.direction);
      setCurrency(editingDebt.currency);
      setAmountRaw(formatInputInitial(editingDebt.amount, editingDebt.currency));
      setPerson(editingDebt.person);
      setNote(editingDebt.note);
      setDate(editingDebt.date);
    } else {
      setDirection('owed_to_me');
      setCurrency('COP');
      setAmountRaw('');
      setPerson('');
      setNote('');
      setDate(todayIso());
    }
  }, [open, editingDebt?.id]);

  const effectiveCurrency = hasPayments && liveDebt ? liveDebt.currency : currency;
  const parsedAmount = parseAmountInput(amountRaw, effectiveCurrency === 'USD');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedPerson = person.trim();
    if (!trimmedPerson) {
      setError('Escribe a quién le debes o quién te debe.');
      return;
    }
    if (parsedAmount <= 0) {
      setError('Ingresa un monto mayor a cero.');
      return;
    }
    if (liveDebt && parsedAmount < liveDebt.paidAmount - 0.005) {
      setError(
        `El total no puede ser menor a lo ya abonado (${formatMoney(liveDebt.paidAmount, effectiveCurrency)}).`,
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Selecciona una fecha válida.');
      return;
    }

    const amount = roundMoney(parsedAmount, effectiveCurrency);
    setSaving(true);
    try {
      if (liveDebt) {
        const autoSettled = liveDebt.settled || liveDebt.paidAmount >= amount - 0.005;
        await updateDebt(liveDebt.id, {
          direction,
          person: trimmedPerson,
          note: note.trim(),
          currency: effectiveCurrency,
          amount,
          date,
          settled: autoSettled,
          settledAt: autoSettled
            ? liveDebt.settledAt ?? new Date().toISOString()
            : null,
        });
      } else {
        await createDebt({
          direction,
          person: trimmedPerson,
          note: note.trim(),
          currency: effectiveCurrency,
          amount,
          paidAmount: 0,
          paymentHistory: [],
          date,
          settled: false,
          settledAt: null,
        });
      }
      onClose();
    } catch {
      // Optimistic context handles error toast
    } finally {
      setSaving(false);
    }
  };

  const handleReopen = async () => {
    if (!liveDebt) return;
    const ok = await confirm({
      title: 'Volver a pendiente',
      description: `"${liveDebt.person}" volverá a tus deudas pendientes.`,
      confirmLabel: 'Reactivar',
    });
    if (!ok) return;
    await updateDebt(liveDebt.id, {
      settled: false,
      settledAt: null,
    });
    onClose();
  };

  const handleDelete = async () => {
    if (!liveDebt) return;
    const txIds = new Set(dataset.transactions.map((t) => t.id));
    const hasLinkedBankTx = liveDebt.paymentHistory.some(
      (p) => Boolean(p.linkedTransactionId && txIds.has(p.linkedTransactionId)),
    );

    const ok = await confirm({
      title: 'Eliminar deuda',
      description: hasLinkedBankTx
        ? `Se eliminará la deuda de "${liveDebt.person}". Los movimientos ya registrados en tus bancos o tarjetas se conservarán.`
        : `Se eliminará la deuda de "${liveDebt.person}".`,
      confirmLabel: 'Eliminar',
      tone: 'danger',
    });
    if (!ok) return;
    await deleteDebt(liveDebt.id);
    onClose();
    onDeleted?.();
  };

  const remaining = liveDebt ? getDebtRemaining(liveDebt) : 0;

  return (
    <SheetModal
      open={open}
      title={liveDebt ? 'Editar deuda' : 'Nueva deuda'}
      onClose={onClose}
      footer={
        <>
          {liveDebt && (
            <>
              <button
                type="button"
                className="btn btn-danger"
                aria-label="Eliminar"
                onClick={handleDelete}
              >
                <Trash2 size={16} />
              </button>
              {!liveDebt.settled && onOpenPayment && remaining > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    onClose();
                    onOpenPayment(liveDebt, false);
                  }}
                >
                  <Plus size={15} />
                  Abonar
                </button>
              )}
              {liveDebt.settled && remaining > 0 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleReopen}
                >
                  <RotateCcw size={15} />
                  Pendiente
                </button>
              )}
            </>
          )}
          <button
            type="submit"
            form="debt-form"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={saving}
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </>
      }
    >
      <form
        id="debt-form"
        onSubmit={handleSubmit}
        style={{ display: 'flex', flexDirection: 'column', gap: 13 }}
      >
        <SegmentedControl
          value={direction}
          onChange={setDirection}
          options={[
            { value: 'owed_to_me', label: 'Me deben', accentClass: 'is-income' },
            { value: 'i_owe', label: 'Debo', accentClass: 'is-expense' },
          ]}
        />

        <div className="field">
          <span className="field-label">
            <span>Moneda</span>
            {hasPayments && (
              <span className="text-muted" style={{ fontWeight: 400 }}>
                Bloqueada por abonos
              </span>
            )}
          </span>
          <div
            style={{
              opacity: hasPayments ? 0.55 : 1,
              pointerEvents: hasPayments ? 'none' : 'auto',
            }}
          >
            <SegmentedControl
              value={effectiveCurrency}
              onChange={(next) => {
                setCurrency(next);
                setAmountRaw('');
              }}
              options={[
                { value: 'COP', label: 'COP (Pesos)' },
                { value: 'USD', label: 'USD (Dólares)' },
              ]}
            />
          </div>
        </div>

        <div className="field">
          <span className="field-label">Monto total ({effectiveCurrency}) *</span>
          <div className="amount-input-box">
            <span className="amount-prefix">
              {effectiveCurrency === 'USD' ? 'US$' : '$'}
            </span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              maxLength={effectiveCurrency === 'USD' ? 12 : 18}
              className="amount-big-input"
              placeholder={effectiveCurrency === 'USD' ? '0.00' : '0'}
              value={amountRaw}
              onChange={(e) =>
                setAmountRaw(
                  effectiveCurrency === 'USD'
                    ? formatTypingUsd(e.target.value)
                    : formatTypingCop(e.target.value),
                )
              }
              autoFocus={!liveDebt}
            />
          </div>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="debt-person">
            {direction === 'owed_to_me' ? 'Quién te debe *' : 'A quién le debes *'}
          </label>
          <input
            id="debt-person"
            type="text"
            className="input"
            placeholder="Ej. Juanes, Mamá"
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            required
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="debt-note">
            Nota breve
          </label>
          <input
            id="debt-note"
            type="text"
            className="input"
            placeholder="Ej. Almuerzo, TV, PS5"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="debt-date">
            Fecha *
          </label>
          <input
            id="debt-date"
            type="date"
            className="input mono"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>

        {liveDebt && !liveDebt.settled && remaining > 0 && onOpenPayment && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              onClose();
              onOpenPayment(liveDebt, true);
            }}
          >
            <Check size={14} />
            Saldar deuda total
          </button>
        )}

        {error && <AlertBanner tone="error">{error}</AlertBanner>}
      </form>
    </SheetModal>
  );
};
