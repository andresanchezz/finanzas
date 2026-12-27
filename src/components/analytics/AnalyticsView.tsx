import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  addDaysIso,
  formatPeriodLabel,
  shiftPeriodAnchor,
  todayIso,
} from '../../lib/dates';
import { computeCustomRangeStats, computeGlobalPeriodStats } from '../../lib/finance';
import { formatMoney } from '../../lib/format';
import type { Currency, PeriodKind, Transaction } from '../../types/finance';
import { AlertBanner } from '../ui/AlertBanner';
import { SegmentedControl } from '../ui/Controls';
import { CalendarPanel } from './CalendarPanel';
import { ColumnChart } from './ColumnChart';
import { DonutChart } from './DonutChart';

type AnalyticsRangeMode = PeriodKind | 'custom';

interface AnalyticsViewProps {
  onSelectTransaction: (tx: Transaction) => void;
  onAddOnDate: (dateIso: string, accountId?: string) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  onSelectTransaction,
  onAddOnDate,
}) => {
  const { dataset } = useFinance();
  const today = todayIso();

  const [selectedAccountId, setSelectedAccountId] = useState<string>('all');
  const [generalCurrency, setGeneralCurrency] = useState<Currency>('COP');
  const [rangeMode, setRangeMode] = useState<AnalyticsRangeMode>('month');
  const [anchorIso, setAnchorIso] = useState(today);
  const [customStart, setCustomStart] = useState(() => addDaysIso(today, -29));
  const [customEnd, setCustomEnd] = useState(today);
  const [donutMode, setDonutMode] = useState<'expense' | 'income'>('expense');

  const accountsById = useMemo(
    () => new Map(dataset.accounts.map((a) => [a.id, a])),
    [dataset.accounts],
  );
  const categoriesById = useMemo(
    () => new Map(dataset.categories.map((c) => [c.id, c])),
    [dataset.categories],
  );
  const subcategoriesById = useMemo(
    () => new Map(dataset.subcategories.map((s) => [s.id, s])),
    [dataset.subcategories],
  );

  const groupedAccounts = useMemo(() => {
    const banks = dataset.accounts
      .filter((a) => !a.archived && a.type === 'bank')
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const cards = dataset.accounts
      .filter((a) => !a.archived && a.type === 'credit_card')
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const archived = dataset.accounts.filter((a) => a.archived);
    return { banks, cards, archived };
  }, [dataset.accounts]);

  const hasUsdAccounts = useMemo(
    () => dataset.accounts.some((a) => a.currency === 'USD'),
    [dataset.accounts],
  );

  const effectiveAccountId =
    selectedAccountId !== 'all' && accountsById.has(selectedAccountId)
      ? selectedAccountId
      : 'all';

  const selectedAccount =
    effectiveAccountId !== 'all' ? accountsById.get(effectiveAccountId) ?? null : null;

  const activeCurrency: Currency = selectedAccount
    ? selectedAccount.currency
    : hasUsdAccounts
      ? generalCurrency
      : 'COP';

  const scopedTransactions = useMemo(() => {
    if (effectiveAccountId !== 'all') {
      return dataset.transactions.filter(
        (tx) =>
          tx.accountId === effectiveAccountId ||
          tx.destinationAccountId === effectiveAccountId,
      );
    }
    return dataset.transactions.filter((tx) => {
      if (tx.currency === activeCurrency) return true;
      if (tx.type === 'transfer' && tx.destinationAccountId) {
        const dst = accountsById.get(tx.destinationAccountId);
        return dst?.currency === activeCurrency;
      }
      return false;
    });
  }, [dataset.transactions, effectiveAccountId, activeCurrency, accountsById]);

  const isCustomRangeValid =
    /^\d{4}-\d{2}-\d{2}$/.test(customStart) &&
    /^\d{4}-\d{2}-\d{2}$/.test(customEnd) &&
    customStart <= customEnd;

  const stats = useMemo(() => {
    if (rangeMode === 'custom') {
      const safeStart = /^\d{4}-\d{2}-\d{2}$/.test(customStart) ? customStart : today;
      const safeEnd = /^\d{4}-\d{2}-\d{2}$/.test(customEnd) ? customEnd : today;
      return computeCustomRangeStats(
        scopedTransactions,
        dataset.categories,
        dataset.subcategories,
        safeStart,
        safeEnd,
        activeCurrency,
      );
    }
    return computeGlobalPeriodStats(
      scopedTransactions,
      dataset.categories,
      dataset.subcategories,
      rangeMode,
      anchorIso,
      activeCurrency,
    );
  }, [
    scopedTransactions,
    dataset.categories,
    dataset.subcategories,
    rangeMode,
    anchorIso,
    customStart,
    customEnd,
    today,
    activeCurrency,
  ]);

  const prevLabel =
    rangeMode === 'week'
      ? 'sem. ant.'
      : rangeMode === 'month'
        ? 'mes ant.'
        : rangeMode === 'year'
          ? 'año ant.'
          : 'per. ant.';

  const handleResetCurrent = () => {
    const nowIso = todayIso();
    if (rangeMode === 'custom') {
      setCustomStart(addDaysIso(nowIso, -29));
      setCustomEnd(nowIso);
    } else {
      setAnchorIso(nowIso);
    }
  };

  return (
    <div className="view-enter">
      <header className="top-header">
        <h1 className="page-title">Análisis</h1>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={handleResetCurrent}
        >
          Actual
        </button>
      </header>

      {/* Account scope filter */}
      <div className="row-gap">
        {selectedAccount && (
          <span
            style={{
              width: 12,
              height: 42,
              borderRadius: 'var(--radius-sm)',
              backgroundColor: selectedAccount.color,
              flexShrink: 0,
            }}
          />
        )}
        <select
          className="select"
          aria-label="Filtrar análisis por cuenta"
          value={effectiveAccountId}
          onChange={(e) => setSelectedAccountId(e.target.value)}
        >
          <option value="all">Todas las cuentas (General)</option>
          {groupedAccounts.banks.length > 0 && (
            <optgroup label="Bancos">
              {groupedAccounts.banks.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </optgroup>
          )}
          {groupedAccounts.cards.length > 0 && (
            <optgroup label="Tarjetas de crédito">
              {groupedAccounts.cards.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </optgroup>
          )}
          {groupedAccounts.archived.length > 0 && (
            <optgroup label="Archivadas">
              {groupedAccounts.archived.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>

      {/* Separate COP / USD switch when viewing General and USD accounts exist */}
      {effectiveAccountId === 'all' && hasUsdAccounts && (
        <SegmentedControl
          value={generalCurrency}
          onChange={setGeneralCurrency}
          options={[
            { value: 'COP', label: 'Cuentas en COP' },
            { value: 'USD', label: 'Cuentas en USD' },
          ]}
        />
      )}

      <SegmentedControl
        value={rangeMode}
        onChange={setRangeMode}
        options={[
          { value: 'week', label: 'Semana' },
          { value: 'month', label: 'Mes' },
          { value: 'year', label: 'Año' },
          { value: 'custom', label: 'Rango' },
        ]}
      />

      {rangeMode === 'custom' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="range-picker-grid">
            <div className="field">
              <label className="field-label" htmlFor="analytics-from">
                Desde
              </label>
              <input
                id="analytics-from"
                type="date"
                className="input mono"
                style={{ height: 38 }}
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="analytics-to">
                Hasta
              </label>
              <input
                id="analytics-to"
                type="date"
                className="input mono"
                style={{ height: 38 }}
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                required
              />
            </div>
          </div>
          {!isCustomRangeValid && (
            <AlertBanner tone="warn">
              La fecha "Desde" debe ser menor o igual a "Hasta".
            </AlertBanner>
          )}
        </div>
      ) : (
        <div className="period-nav">
          <button
            type="button"
            className="btn-icon"
            style={{ width: 32, height: 32, border: 'none' }}
            aria-label="Periodo anterior"
            onClick={() =>
              setAnchorIso((prev) => shiftPeriodAnchor(rangeMode, prev, -1))
            }
          >
            <ChevronLeft size={16} />
          </button>
          <span className="period-nav-label">
            {formatPeriodLabel(rangeMode, anchorIso)}
          </span>
          <button
            type="button"
            className="btn-icon"
            style={{ width: 32, height: 32, border: 'none' }}
            aria-label="Periodo siguiente"
            onClick={() =>
              setAnchorIso((prev) => shiftPeriodAnchor(rangeMode, prev, 1))
            }
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* Period Summary (1 datum per row, strict single currency) */}
      <div className="kv-list">
        <div className="kv-row">
          <span className="kv-label">Ingresos</span>
          <div className="kv-value-col">
            <div className="kv-value amount text-income">
              +{formatMoney(stats.income, activeCurrency)}
            </div>
            {stats.incomeDeltaPct !== null && (
              <div
                className={`kv-sub mono ${
                  stats.incomeDeltaPct >= 0 ? 'text-income' : 'text-expense'
                }`}
              >
                {stats.incomeDeltaPct > 0
                  ? `+${stats.incomeDeltaPct}%`
                  : `${stats.incomeDeltaPct}%`}{' '}
                {prevLabel}
              </div>
            )}
          </div>
        </div>

        <div className="kv-row">
          <span className="kv-label">Egresos</span>
          <div className="kv-value-col">
            <div className="kv-value amount text-expense">
              -{formatMoney(stats.expense, activeCurrency)}
            </div>
            {stats.expenseDeltaPct !== null && (
              <div
                className={`kv-sub mono ${
                  stats.expenseDeltaPct <= 0 ? 'text-income' : 'text-expense'
                }`}
              >
                {stats.expenseDeltaPct > 0
                  ? `+${stats.expenseDeltaPct}%`
                  : `${stats.expenseDeltaPct}%`}{' '}
                {prevLabel}
              </div>
            )}
          </div>
        </div>

        <div className="kv-row">
          <span className="kv-label">Balance ({activeCurrency})</span>
          <div className="kv-value-col">
            <div
              className={`kv-value amount ${
                stats.net >= 0 ? 'text-income' : 'text-expense'
              }`}
            >
              {formatMoney(stats.net, activeCurrency, { showSign: true })}
            </div>
          </div>
        </div>
      </div>

      {/* Chart 1: Pie / Donut by Category (%) */}
      <DonutChart
        items={donutMode === 'expense' ? stats.expenseByCategory : stats.incomeByCategory}
        total={donutMode === 'expense' ? stats.expense : stats.income}
        currency={activeCurrency}
        mode={donutMode}
        onModeChange={setDonutMode}
      />

      {/* Chart 2: Columns over Week / Month / Year / Custom Range */}
      <ColumnChart buckets={stats.buckets} currency={activeCurrency} />

      {/* Interactive Daily Calendar */}
      <CalendarPanel
        transactions={scopedTransactions}
        currency={activeCurrency}
        accountsById={accountsById}
        categoriesById={categoriesById}
        subcategoriesById={subcategoriesById}
        perspectiveAccountId={
          effectiveAccountId !== 'all' ? effectiveAccountId : undefined
        }
        onSelectTransaction={onSelectTransaction}
        onAddOnDate={(dateIso) =>
          onAddOnDate(
            dateIso,
            effectiveAccountId !== 'all' ? effectiveAccountId : undefined,
          )
        }
      />
    </div>
  );
};
