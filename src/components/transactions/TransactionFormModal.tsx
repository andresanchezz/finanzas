import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Play, Trash2 } from 'lucide-react';
import { useFeedback } from '../../context/FeedbackContext';
import { useFinance } from '../../context/FinanceContext';
import { getWeekday, parseIsoParts, todayIso } from '../../lib/dates';
import {
  formatInputInitial,
  formatMoney,
  formatTypingCop,
  formatTypingUsd,
  parseAmountInput,
  roundMoney,
} from '../../lib/format';
import type {
  RecurrenceFrequency,
  RecurringRule,
  Transaction,
  TransactionType,
} from '../../types/finance';
import { AlertBanner } from '../ui/AlertBanner';
import { SegmentedControl, ToggleRow } from '../ui/Controls';
import { SheetModal } from '../ui/SheetModal';

export interface TransactionModalPreset {
  type?: TransactionType;
  accountId?: string;
  destinationAccountId?: string;
  date?: string;
  amount?: number;
  exchangeRate?: number;
  startAsAutomatic?: boolean;
}

interface TransactionFormModalProps {
  open: boolean;
  editingTransaction: Transaction | null;
  editingRule: RecurringRule | null;
  preset?: TransactionModalPreset | null;
  onClose: () => void;
}

export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  open,
  editingTransaction,
  editingRule,
  preset,
  onClose,
}) => {
  const {
    dataset,
    createTransaction,
    updateTransaction,
    deleteTransaction,
    createRecurringRule,
    updateRecurringRule,
    deleteRecurringRule,
    runRecurringRuleNow,
  } = useFinance();
  const { confirm } = useFeedback();

  const activeAccounts = useMemo(
    () =>
      dataset.accounts
        .filter((a) => !a.archived)
        .sort((a, b) => {
          if (a.type !== b.type) return a.type === 'bank' ? -1 : 1;
          return a.sortOrder - b.sortOrder;
        }),
    [dataset.accounts],
  );

  const [type, setType] = useState<TransactionType>('expense');
  const [accountId, setAccountId] = useState('');
  const [destinationAccountId, setDestinationAccountId] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [subcategoryId, setSubcategoryId] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(todayIso());
  const [amountRaw, setAmountRaw] = useState('');
  const [rateRaw, setRateRaw] = useState('');
  const [isFreeUsdIncome, setIsFreeUsdIncome] = useState(false);
  const [customDestRaw, setCustomDestRaw] = useState('');

  // Automatic rule controls
  const [isAutomatic, setIsAutomatic] = useState(false);
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('monthly');
  const [ruleActive, setRuleActive] = useState(true);

  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isEditingTx = Boolean(editingTransaction);
  const isEditingRule = Boolean(editingRule);
  const initializedForKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      initializedForKeyRef.current = null;
      return;
    }

    const sessionKey = `${editingTransaction?.id ?? ''}|${editingRule?.id ?? ''}|${
      preset?.accountId ?? ''
    }|${preset?.destinationAccountId ?? ''}|${preset?.type ?? ''}|${
      preset?.date ?? ''
    }|${preset?.startAsAutomatic ? '1' : '0'}`;

    if (initializedForKeyRef.current === sessionKey) return;
    initializedForKeyRef.current = sessionKey;

    setFormError(null);
    setSaving(false);

    const defaultAccId =
      preset?.accountId ??
      activeAccounts[0]?.id ??
      dataset.accounts[0]?.id ??
      '';
    const defaultDstId =
      preset?.destinationAccountId ??
      activeAccounts.find((a) => a.id !== defaultAccId)?.id ??
      '';
    const defaultRate = preset?.exchangeRate
      ? formatInputInitial(preset.exchangeRate, 'COP')
      : '';

    if (editingTransaction) {
      const tx = editingTransaction;
      const srcAcc = dataset.accounts.find((a) => a.id === tx.accountId);
      const dstAcc = tx.destinationAccountId
        ? dataset.accounts.find((a) => a.id === tx.destinationAccountId)
        : null;
      const isCross =
        tx.type === 'transfer' &&
        Boolean(srcAcc && dstAcc && srcAcc.currency !== dstAcc.currency);

      setType(tx.type);
      setAccountId(tx.accountId);
      setDestinationAccountId(tx.destinationAccountId ?? defaultDstId);
      setCategoryId(tx.categoryId);
      setSubcategoryId(tx.subcategoryId);
      setDescription(tx.description);
      setDate(tx.date);
      setAmountRaw(formatInputInitial(tx.amount, tx.currency));
      const wasFreeUsd =
        tx.type === 'income' &&
        tx.currency === 'USD' &&
        tx.amountCop === 0 &&
        (tx.exchangeRate === 0 || tx.exchangeRate === null);
      setIsFreeUsdIncome(wasFreeUsd);
      setRateRaw(
        !wasFreeUsd && tx.exchangeRate && tx.exchangeRate > 0
          ? formatInputInitial(tx.exchangeRate, 'COP')
          : '',
      );
      setCustomDestRaw(
        isCross && dstAcc && tx.destinationAmount !== null
          ? formatInputInitial(tx.destinationAmount, dstAcc.currency)
          : '',
      );
      setIsAutomatic(false);
      setFrequency('monthly');
      setRuleActive(true);
      return;
    }

    if (editingRule) {
      const r = editingRule;
      const srcAcc = dataset.accounts.find((a) => a.id === r.accountId);
      const dstAcc = r.destinationAccountId
        ? dataset.accounts.find((a) => a.id === r.destinationAccountId)
        : null;
      const isCross =
        r.type === 'transfer' &&
        Boolean(srcAcc && dstAcc && srcAcc.currency !== dstAcc.currency);

      setType(r.type);
      setAccountId(r.accountId);
      setDestinationAccountId(r.destinationAccountId ?? defaultDstId);
      setCategoryId(r.categoryId);
      setSubcategoryId(r.subcategoryId);
      setDescription(r.description);
      setDate(r.nextRunDate);
      setAmountRaw(formatInputInitial(r.amount, r.currency));
      const wasFreeUsd =
        r.type === 'income' &&
        r.currency === 'USD' &&
        r.amountCop === 0 &&
        (r.exchangeRate === 0 || r.exchangeRate === null);
      setIsFreeUsdIncome(wasFreeUsd);
      setRateRaw(
        !wasFreeUsd && r.exchangeRate && r.exchangeRate > 0
          ? formatInputInitial(r.exchangeRate, 'COP')
          : '',
      );
      setCustomDestRaw(
        isCross && dstAcc && r.destinationAmount !== null
          ? formatInputInitial(r.destinationAmount, dstAcc.currency)
          : '',
      );
      setIsAutomatic(true);
      setFrequency(r.frequency);
      setRuleActive(r.active);
      return;
    }

    setType(preset?.type ?? 'expense');
    setAccountId(defaultAccId);
    setDestinationAccountId(defaultDstId);
    setCategoryId(null);
    setSubcategoryId(null);
    setDescription('');
    setDate(preset?.date ?? todayIso());
    setAmountRaw(
      preset?.amount && preset.amount > 0
        ? formatInputInitial(
            preset.amount,
            activeAccounts.find((a) => a.id === defaultAccId)?.currency ?? 'COP',
          )
        : '',
    );
    setIsFreeUsdIncome(false);
    setRateRaw(defaultRate);
    setCustomDestRaw('');
    setIsAutomatic(Boolean(preset?.startAsAutomatic));
    setFrequency('monthly');
    setRuleActive(true);
  }, [
    open,
    editingTransaction,
    editingRule,
    preset,
    activeAccounts,
    dataset.accounts,
  ]);

  const sourceAccount = useMemo(
    () => dataset.accounts.find((a) => a.id === accountId) ?? null,
    [dataset.accounts, accountId],
  );
  const destAccount = useMemo(
    () => dataset.accounts.find((a) => a.id === destinationAccountId) ?? null,
    [dataset.accounts, destinationAccountId],
  );

  const isSourceUsd = sourceAccount?.currency === 'USD';
  const canBeFreeUsdIncome = isSourceUsd && type === 'income';
  const effectiveFreeUsd = canBeFreeUsdIncome && isFreeUsdIncome;
  const isCrossCurrencyTransfer =
    type === 'transfer' &&
    Boolean(sourceAccount && destAccount && sourceAccount.currency !== destAccount.currency);
  const needsUsdRate = (isSourceUsd && !effectiveFreeUsd) || isCrossCurrencyTransfer;

  const parsedAmount = parseAmountInput(amountRaw, isSourceUsd);
  const parsedRate = parseAmountInput(rateRaw, false);

  const usdRatePreview = useMemo(() => {
    if (!needsUsdRate || parsedAmount <= 0 || parsedRate <= 0) return null;
    if (isCrossCurrencyTransfer && sourceAccount && destAccount) {
      const autoDest =
        sourceAccount.currency === 'COP'
          ? roundMoney(parsedAmount / parsedRate, 'USD')
          : roundMoney(parsedAmount * parsedRate, 'COP');
      const finalDest =
        customDestRaw.trim() !== ''
          ? parseAmountInput(customDestRaw, destAccount.currency === 'USD')
          : autoDest;
      return {
        label: `Recibe ${destAccount.name}:`,
        value: formatMoney(finalDest, destAccount.currency),
        autoDest,
      };
    }
    if (isSourceUsd) {
      return {
        label: 'Equivalente en COP:',
        value: formatMoney(roundMoney(parsedAmount * parsedRate, 'COP'), 'COP'),
        autoDest: null,
      };
    }
    return null;
  }, [
    needsUsdRate,
    isCrossCurrencyTransfer,
    isSourceUsd,
    sourceAccount,
    destAccount,
    parsedAmount,
    parsedRate,
    customDestRaw,
  ]);

  const selectableSourceAccounts = useMemo(() => {
    const list = [...activeAccounts];
    if (accountId && !list.some((a) => a.id === accountId)) {
      const archivedMatch = dataset.accounts.find((a) => a.id === accountId);
      if (archivedMatch) list.push(archivedMatch);
    }
    return list;
  }, [activeAccounts, accountId, dataset.accounts]);

  const selectableDestAccounts = useMemo(() => {
    const list = activeAccounts.filter((a) => a.id !== accountId);
    if (
      destinationAccountId &&
      destinationAccountId !== accountId &&
      !list.some((a) => a.id === destinationAccountId)
    ) {
      const archivedMatch = dataset.accounts.find((a) => a.id === destinationAccountId);
      if (archivedMatch) list.push(archivedMatch);
    }
    return list;
  }, [activeAccounts, accountId, destinationAccountId, dataset.accounts]);

  const availableCategories = useMemo(() => {
    if (type === 'transfer') return [];
    return dataset.categories
      .filter((c) => c.type === type && (!c.archived || c.id === categoryId))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [dataset.categories, type, categoryId]);

  const availableSubcategories = useMemo(() => {
    if (!categoryId) return [];
    return dataset.subcategories.filter(
      (s) => s.categoryId === categoryId && (!s.archived || s.id === subcategoryId),
    );
  }, [dataset.subcategories, categoryId, subcategoryId]);

  useEffect(() => {
    if (type === 'transfer') {
      setCategoryId(null);
      setSubcategoryId(null);
      return;
    }
    if (categoryId) {
      const cat = dataset.categories.find((c) => c.id === categoryId);
      if (cat && cat.type !== type) {
        setCategoryId(null);
        setSubcategoryId(null);
      }
    }
  }, [type, categoryId, dataset.categories]);

  const buildNormalizedPayload = () => {
    if (!sourceAccount) {
      throw new Error('Primero crea al menos un banco o tarjeta.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Selecciona una fecha válida.');
    }
    if (parsedAmount <= 0) {
      throw new Error('Ingresa un monto mayor a cero.');
    }
    if (needsUsdRate && parsedRate <= 0) {
      throw new Error('Ingresa la tasa actual del dólar (COP).');
    }
    if (type !== 'transfer' && !categoryId) {
      throw new Error('Selecciona una categoría.');
    }
    if (type === 'transfer') {
      if (!destAccount) throw new Error('Selecciona la cuenta destino.');
      if (destAccount.id === sourceAccount.id) {
        throw new Error('La cuenta origen y destino deben ser diferentes.');
      }
    }

    const nativeAmount = roundMoney(parsedAmount, sourceAccount.currency);
    if (nativeAmount <= 0) {
      throw new Error('El monto debe ser mayor a cero.');
    }

    const exchangeRate: number | null = effectiveFreeUsd
      ? 0
      : needsUsdRate
        ? parsedRate
        : null;
    let amountCop = effectiveFreeUsd
      ? 0
      : sourceAccount.currency === 'USD'
        ? roundMoney(nativeAmount * parsedRate, 'COP')
        : roundMoney(nativeAmount, 'COP');
    let destinationAmount: number | null = null;

    if (type === 'transfer' && destAccount) {
      if (sourceAccount.currency === destAccount.currency) {
        destinationAmount = nativeAmount;
      } else {
        const autoDest =
          sourceAccount.currency === 'COP'
            ? roundMoney(nativeAmount / parsedRate, 'USD')
            : roundMoney(nativeAmount * parsedRate, 'COP');
        const customDest =
          customDestRaw.trim() !== ''
            ? parseAmountInput(customDestRaw, destAccount.currency === 'USD')
            : 0;
        destinationAmount =
          customDest > 0 ? roundMoney(customDest, destAccount.currency) : autoDest;
        if (destinationAmount <= 0) {
          throw new Error(
            'El monto convertido en la cuenta destino es demasiado pequeño (debe ser mayor a 0).',
          );
        }
        amountCop =
          sourceAccount.currency === 'COP'
            ? roundMoney(nativeAmount, 'COP')
            : roundMoney(destinationAmount, 'COP');
      }
    }

    const catName = categoryId
      ? dataset.categories.find((c) => c.id === categoryId)?.name ?? ''
      : '';
    const autoFallbackDesc =
      description.trim() ||
      (type === 'transfer' && destAccount
        ? `Transferencia a ${destAccount.name}`
        : catName || (type === 'income' ? 'Ingreso' : 'Gasto'));

    return {
      type,
      accountId: sourceAccount.id,
      destinationAccountId: type === 'transfer' && destAccount ? destAccount.id : null,
      categoryId: type === 'transfer' ? null : categoryId,
      subcategoryId: type === 'transfer' ? null : subcategoryId,
      description: isAutomatic || isEditingRule ? autoFallbackDesc : description.trim(),
      currency: sourceAccount.currency,
      amount: nativeAmount,
      exchangeRate,
      originalUsdAmount: null,
      amountCop,
      destinationAmount,
    };
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    let payload: ReturnType<typeof buildNormalizedPayload>;
    try {
      payload = buildNormalizedPayload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Revisa los datos');
      return;
    }

    setSaving(true);
    try {
      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, {
          ...payload,
          date,
        });
      } else if (editingRule) {
        const { day } = parseIsoParts(date);
        await updateRecurringRule(editingRule.id, {
          ...payload,
          frequency,
          dayOfMonth: frequency === 'weekly' ? null : day,
          dayOfWeek: frequency === 'weekly' ? getWeekday(date) : null,
          nextRunDate: date,
          active: ruleActive,
        });
      } else if (isAutomatic) {
        const { day } = parseIsoParts(date);
        await createRecurringRule(
          {
            ...payload,
            frequency,
            dayOfMonth: frequency === 'weekly' ? null : day,
            dayOfWeek: frequency === 'weekly' ? getWeekday(date) : null,
            nextRunDate: date,
            active: true,
          },
          true,
        );
      } else {
        await createTransaction({
          ...payload,
          date,
          recurringRuleId: null,
          scheduledDate: null,
          isAutomatic: false,
        });
      }
      onClose();
    } catch {
      // Optimistic context handles error toast
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateToday = async () => {
    if (!editingTransaction) return;
    let payload: ReturnType<typeof buildNormalizedPayload>;
    try {
      payload = buildNormalizedPayload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Revisa los datos');
      return;
    }
    setSaving(true);
    try {
      await createTransaction({
        ...payload,
        date: todayIso(),
        recurringRuleId: null,
        scheduledDate: null,
        isAutomatic: false,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (editingTransaction) {
      const ok = await confirm({
        title: 'Eliminar movimiento',
        description:
          'Se eliminará este registro y se actualizará el saldo de la cuenta automáticamente.',
        confirmLabel: 'Eliminar',
        tone: 'danger',
      });
      if (!ok) return;
      await deleteTransaction(editingTransaction.id);
      onClose();
    } else if (editingRule) {
      const ok = await confirm({
        title: 'Eliminar automático',
        description:
          'Dejará de ejecutarse en el futuro. Los movimientos ya registrados en el historial se conservarán.',
        confirmLabel: 'Eliminar',
        tone: 'danger',
      });
      if (!ok) return;
      await deleteRecurringRule(editingRule.id);
      onClose();
    }
  };

  const handleRunRuleNow = async () => {
    if (!editingRule) return;
    const ok = await confirm({
      title: 'Ejecutar movimiento ahora',
      description: `Se registrará "${editingRule.description}" con fecha de hoy sin alterar su próxima fecha programada.`,
      confirmLabel: 'Registrar hoy',
    });
    if (!ok) return;
    await runRecurringRuleNow(editingRule);
    onClose();
  };

  const modalTitle = editingTransaction
    ? 'Editar movimiento'
    : editingRule
      ? 'Editar automático'
      : isAutomatic
        ? 'Nuevo automático'
        : 'Registrar movimiento';

  return (
    <SheetModal
      open={open}
      title={modalTitle}
      onClose={onClose}
      footer={
        <>
          {(isEditingTx || isEditingRule) && (
            <button
              type="button"
              className="btn btn-danger"
              aria-label="Eliminar"
              onClick={handleDelete}
            >
              <Trash2 size={16} />
            </button>
          )}
          {isEditingTx && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleDuplicateToday}
              disabled={saving}
              title="Duplicar con fecha de hoy"
            >
              <Copy size={15} />
              Hoy
            </button>
          )}
          {isEditingRule && (
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleRunRuleNow}
              disabled={saving}
              title="Registrar una copia hoy"
            >
              <Play size={15} />
              Ahora
            </button>
          )}
          <button
            type="submit"
            form="tx-form"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={saving || activeAccounts.length === 0}
          >
            {saving
              ? 'Guardando...'
              : editingTransaction || editingRule
                ? 'Guardar cambios'
                : isAutomatic
                  ? 'Guardar automático'
                  : 'Guardar'}
          </button>
        </>
      }
    >
      {activeAccounts.length === 0 ? (
        <AlertBanner tone="warn">
          Primero crea un banco o tarjeta de crédito en la pantalla de Cuentas.
        </AlertBanner>
      ) : (
        <form
          id="tx-form"
          onSubmit={handleSave}
          style={{ display: 'flex', flexDirection: 'column', gap: 13 }}
        >
          <SegmentedControl
            value={type}
            onChange={setType}
            options={[
              { value: 'expense', label: 'Gasto', accentClass: 'is-expense' },
              { value: 'income', label: 'Ingreso', accentClass: 'is-income' },
              { value: 'transfer', label: 'Transferencia', accentClass: 'is-transfer' },
            ]}
          />

          {/* Amount input */}
          <div className="field">
            <span className="field-label">
              Monto ({isSourceUsd ? 'USD' : 'COP'})
            </span>
            <div className="amount-input-box">
              <span className="amount-prefix">{isSourceUsd ? 'US$' : '$'}</span>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                maxLength={isSourceUsd ? 12 : 18}
                className="amount-big-input"
                placeholder={isSourceUsd ? '0.00' : '0'}
                value={amountRaw}
                onChange={(e) =>
                  setAmountRaw(
                    isSourceUsd
                      ? formatTypingUsd(e.target.value)
                      : formatTypingCop(e.target.value),
                  )
                }
                autoFocus={!isEditingTx && !isEditingRule}
              />
            </div>
          </div>

          {/* Account selector(s) */}
          <div className="field">
            <label className="field-label" htmlFor="tx-account">
              {type === 'transfer' ? 'Cuenta origen' : 'Cuenta'}
            </label>
            <select
              id="tx-account"
              className="select"
              value={accountId}
              onChange={(e) => {
                const nextId = e.target.value;
                const prevAcc = dataset.accounts.find((a) => a.id === accountId);
                const nextAcc = dataset.accounts.find((a) => a.id === nextId);
                setAccountId(nextId);
                setCustomDestRaw('');
                if (destinationAccountId === nextId) {
                  const fallbackDst =
                    activeAccounts.find((a) => a.id !== nextId)?.id ?? '';
                  setDestinationAccountId(fallbackDst);
                }
                if (prevAcc && nextAcc && prevAcc.currency !== nextAcc.currency) {
                  setAmountRaw('');
                  setRateRaw('');
                }
              }}
            >
              {selectableSourceAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.type === 'credit_card' ? 'Tarjeta' : 'Banco'} ·{' '}
                  {acc.currency}
                  {acc.archived ? ' · Archivada' : ''})
                </option>
              ))}
            </select>
          </div>

          {type === 'transfer' && (
            <div className="field">
              <label className="field-label" htmlFor="tx-dest-account">
                Cuenta destino
              </label>
              <select
                id="tx-dest-account"
                className="select"
                value={destinationAccountId}
                onChange={(e) => {
                  setDestinationAccountId(e.target.value);
                  setCustomDestRaw('');
                  setRateRaw('');
                }}
              >
                <option value="">Seleccionar destino...</option>
                {selectableDestAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.type === 'credit_card' ? 'Tarjeta' : 'Banco'} ·{' '}
                    {acc.currency}
                    {acc.archived ? ' · Archivada' : ''})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Optional toggle for free USD rewards/cashback/bonuses ($ 0 COP cost) */}
          {canBeFreeUsdIncome && (
            <ToggleRow
              title="Gratis / Bono (costo $ 0)"
              description="Suma dólares sin sumar costo en pesos, bajando tu tasa efectiva real."
              checked={isFreeUsdIncome}
              onChange={(checked) => {
                setIsFreeUsdIncome(checked);
                if (checked) setRateRaw('');
              }}
            />
          )}

          {/* Exchange rate for USD movements and COP <-> USD transfers */}
          {needsUsdRate && (
            <div
              className="ledger-box"
              style={{
                padding: 11,
                background: 'var(--surface-alt)',
                display: 'flex',
                flexDirection: 'column',
                gap: 9,
              }}
            >
              <div className="field">
                <label className="field-label" htmlFor="tx-rate">
                  <span>Tasa del dólar (COP) *</span>
                </label>
                <input
                  id="tx-rate"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={12}
                  className="input mono"
                  placeholder="4.200"
                  value={rateRaw}
                  onChange={(e) => setRateRaw(formatTypingCop(e.target.value, 7))}
                  required
                />
              </div>

              {usdRatePreview && (
                <div className="row-between" style={{ fontSize: 13.5 }}>
                  <span className="text-secondary">{usdRatePreview.label}</span>
                  <strong className="mono">{usdRatePreview.value}</strong>
                </div>
              )}

              {isCrossCurrencyTransfer && destAccount && (
                <div className="field">
                  <label className="field-label" htmlFor="tx-dest-override">
                    <span>Monto exacto en {destAccount.name} (opcional)</span>
                  </label>
                  <input
                    id="tx-dest-override"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={destAccount.currency === 'USD' ? 12 : 18}
                    className="input mono"
                    placeholder={
                      usdRatePreview?.autoDest !== null &&
                      usdRatePreview?.autoDest !== undefined
                        ? `Auto: ${formatInputInitial(usdRatePreview.autoDest, destAccount.currency)}`
                        : 'Calculado por la tasa'
                    }
                    value={customDestRaw}
                    onChange={(e) =>
                      setCustomDestRaw(
                        destAccount.currency === 'USD'
                          ? formatTypingUsd(e.target.value)
                          : formatTypingCop(e.target.value),
                      )
                    }
                  />
                </div>
              )}
            </div>
          )}

          {/* Category & Subcategory chips */}
          {type !== 'transfer' && (
            <>
              <div className="field">
                <span className="field-label">Categoría *</span>
                <div className="chips-wrap">
                  {availableCategories.map((cat) => {
                    const selected = cat.id === categoryId;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        className={`chip ${selected ? 'selected' : ''}`}
                        onClick={() => {
                          if (!selected) {
                            setCategoryId(cat.id);
                            setSubcategoryId(null);
                          }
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
              </div>

              {availableSubcategories.length > 0 && (
                <div className="field">
                  <span className="field-label">Subcategoría</span>
                  <div className="chips-wrap">
                    {availableSubcategories.map((sub) => {
                      const selected = sub.id === subcategoryId;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          className={`chip ${selected ? 'selected' : ''}`}
                          onClick={() => setSubcategoryId(selected ? null : sub.id)}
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

          {/* Description & Date (1 field per row) */}
          <div className="field">
            <label className="field-label" htmlFor="tx-desc">
              Nota / Nombre
            </label>
            <input
              id="tx-desc"
              type="text"
              className="input"
              placeholder={
                isAutomatic ? 'Ej. Sueldo, Arriendo' : 'Ej. Almuerzo, Mercado'
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="tx-date">
              {isAutomatic || isEditingRule ? 'Próxima fecha *' : 'Fecha *'}
            </label>
            <input
              id="tx-date"
              type="date"
              className="input mono"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>

          {!isEditingTx && !isEditingRule && (
            <ToggleRow
              title="Automático"
              checked={isAutomatic}
              onChange={setIsAutomatic}
            />
          )}

          {(isAutomatic || isEditingRule) && (
            <div
              className="ledger-box"
              style={{
                padding: 12,
                background: 'var(--surface-alt)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div className="field">
                <span className="field-label">Frecuencia</span>
                <SegmentedControl
                  value={frequency}
                  onChange={setFrequency}
                  options={[
                    { value: 'monthly', label: 'Mensual' },
                    { value: 'biweekly', label: 'Quincenal' },
                    { value: 'weekly', label: 'Semanal' },
                  ]}
                />
              </div>

              <span className="text-muted" style={{ fontSize: 12 }}>
                {frequency === 'monthly' &&
                  `Se repetirá cada mes el día ${parseIsoParts(date).day}.`}
                {frequency === 'biweekly' &&
                  (parseIsoParts(date).day === 15 || parseIsoParts(date).day >= 30
                    ? 'Alternará entre el día 15 y fin de mes (día 30 / 28).'
                    : 'Se repetirá cada 14 días a partir de la fecha seleccionada.')}
                {frequency === 'weekly' &&
                  'Se repetirá cada 7 días a partir de la fecha seleccionada.'}
              </span>

              {isEditingRule && (
                <ToggleRow
                  title="Automático activo"
                  description="Si lo pausas, no se registrará hasta reactivarlo."
                  checked={ruleActive}
                  onChange={setRuleActive}
                />
              )}
            </div>
          )}

          {formError && <AlertBanner tone="error">{formError}</AlertBanner>}
        </form>
      )}
    </SheetModal>
  );
};
