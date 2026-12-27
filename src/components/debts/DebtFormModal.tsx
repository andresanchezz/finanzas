import React, { useEffect, useState } from 'react';
import { Check, RotateCcw, Trash2 } from 'lucide-react';
import { useFeedback } from '../../context/FeedbackContext';
import { useFinance } from '../../context/FinanceContext';
import { todayIso } from '../../lib/dates';
import {
  formatInputInitial,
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
}

export const DebtFormModal: React.FC<DebtFormModalProps> = ({
  open,
  editingDebt,
  onClose,
}) => {
  const { createDebt, updateDebt, deleteDebt } = useFinance();
  const { confirm } = useFeedback();

  const [direction, setDirection] = useState<DebtDirection>('owed_to_me');
  const [currency, setCurrency] = useState<Currency>('COP');
  const [amountRaw, setAmountRaw] = useState('');
  const [person, setPerson] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(todayIso());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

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
  }, [open, editingDebt]);

  const parsedAmount = parseAmountInput(amountRaw, currency === 'USD');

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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Selecciona una fecha válida.');
      return;
    }

    const amount = roundMoney(parsedAmount, currency);
    setSaving(true);
    try {
      if (editingDebt) {
        await updateDebt(editingDebt.id, {
          direction,
          person: trimmedPerson,
          note: note.trim(),
          currency,
          amount,
          date,
        });
      } else {
        await createDebt({
          direction,
          person: trimmedPerson,
          note: note.trim(),
          currency,
          amount,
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

  const handleToggleSettled = async () => {
    if (!editingDebt) return;
    const willSettle = !editingDebt.settled;
    const ok = await confirm({
      title: willSettle ? 'Marcar como saldada' : 'Volver a pendiente',
      description: willSettle
        ? `"${editingDebt.person}" pasará a deudas saldadas. No altera el saldo de tus bancos.`
        : `"${editingDebt.person}" volverá a tus deudas pendientes.`,
      confirmLabel: willSettle ? 'Saldar' : 'Reactivar',
    });
    if (!ok) return;
    await updateDebt(editingDebt.id, {
      settled: willSettle,
      settledAt: willSettle ? new Date().toISOString() : null,
    });
    onClose();
  };

  const handleDelete = async () => {
    if (!editingDebt) return;
    const ok = await confirm({
      title: 'Eliminar deuda',
      description: `Se eliminará este recordatorio de "${editingDebt.person}".`,
      confirmLabel: 'Eliminar',
      tone: 'danger',
    });
    if (!ok) return;
    await deleteDebt(editingDebt.id);
    onClose();
  };

  return (
    <SheetModal
      open={open}
      title={editingDebt ? 'Editar deuda' : 'Nueva deuda'}
      onClose={onClose}
      footer={
        <>
          {editingDebt && (
            <>
              <button
                type="button"
                className="btn btn-danger"
                aria-label="Eliminar"
                onClick={handleDelete}
              >
                <Trash2 size={16} />
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleToggleSettled}
              >
                {editingDebt.settled ? <RotateCcw size={15} /> : <Check size={15} />}
                {editingDebt.settled ? 'Pendiente' : 'Saldada'}
              </button>
            </>
          )}
          <button
            type="submit"
            form="debt-form"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={saving}
          >
            {saving ? 'Guardando...' : editingDebt ? 'Guardar cambios' : 'Guardar'}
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
          <span className="field-label">Moneda</span>
          <SegmentedControl
            value={currency}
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

        <div className="field">
          <span className="field-label">Monto ({currency}) *</span>
          <div className="amount-input-box">
            <span className="amount-prefix">{currency === 'USD' ? 'US$' : '$'}</span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              spellCheck={false}
              maxLength={currency === 'USD' ? 12 : 18}
              className="amount-big-input"
              placeholder={currency === 'USD' ? '0.00' : '0'}
              value={amountRaw}
              onChange={(e) =>
                setAmountRaw(
                  currency === 'USD'
                    ? formatTypingUsd(e.target.value)
                    : formatTypingCop(e.target.value),
                )
              }
              autoFocus={!editingDebt}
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
            placeholder="Ej. Juan, Mamá, Carlos"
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
            placeholder="Ej. Almuerzo, boletas, préstamo"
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

        {error && <AlertBanner tone="error">{error}</AlertBanner>}
      </form>
    </SheetModal>
  );
};
