import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import {
  formatDisplayDate,
  formatPeriodLabel,
  getPeriodRange,
  shiftPeriodAnchor,
  todayIso,
} from '../../lib/dates';
import { computeAccountPeriodTotals, computeUsdStagedBasis } from '../../lib/finance';
import { formatMoney, formatRate } from '../../lib/format';
import type {
  Account,
  PeriodKind,
  RecurringRule,
  Transaction,
} from '../../types/finance';
import { AutomaticsSection } from '../transactions/AutomaticsSection';
import { TransactionRow } from '../transactions/TransactionRow';
import { SegmentedControl } from '../ui/Controls';

interface AccountDetailViewProps {
  account: Account;
  onBack: () => void;
  onEditAccount: (account: Account) => void;
  onNewTransaction: (
    accountId: string,
    preset?: {
      type?: 'transfer';
      amount?: number;
      exchangeRate?: number;
      destinationAccountId?: string;
      startAsAutomatic?: boolean;
    },
  ) => void;
  onSelectTransaction: (tx: Transaction) => void;
  onSelectRule: (rule: RecurringRule) => void;
}

export const AccountDetailView: React.FC<AccountDetailViewProps> = ({
  account,
  onBack,
  onEditAccount,
  onNewTransaction,
  onSelectTransaction,
  onSelectRule,
}) => {
  const { dataset, balances } = useFinance();
  const [periodKind, setPeriodKind] = useState<PeriodKind>('month');
  const [anchorIso, setAnchorIso] = useState(todayIso());
  const [listScope, setListScope] = useState<'period' | 'all'>('period');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const balance = balances.get(account.id) ?? account.initialBalance;
  const isCard = account.type === 'credit_card';
  const isUsd = account.currency === 'USD';
  const usdBasis = useMemo(
    () => (isUsd ? computeUsdStagedBasis(account, dataset.transactions) : null),
    [isUsd, account, dataset.transactions],
  );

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

  const range = useMemo(
    () => getPeriodRange(periodKind, anchorIso),
    [periodKind, anchorIso],
  );

  const accountTransactions = useMemo(
    () =>
      dataset.transactions.filter(
        (t) => t.accountId === account.id || t.destinationAccountId === account.id,
      ),
    [dataset.transactions, account.id],
  );

  const periodTotals = useMemo(
    () => computeAccountPeriodTotals(account, accountTransactions, range),
    [account, accountTransactions, range],
  );

  const filteredTransactions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accountTransactions.filter((tx) => {
      if (listScope === 'period' && (tx.date < range.start || tx.date > range.end)) {
        return false;
      }
      if (categoryFilter === 'transfer') {
        if (tx.type !== 'transfer') return false;
      } else if (categoryFilter !== 'all') {
        if (tx.categoryId !== categoryFilter) return false;
      }
      if (q) {
        const cat = tx.categoryId ? categoriesById.get(tx.categoryId)?.name ?? '' : '';
        const sub = tx.subcategoryId
          ? subcategoriesById.get(tx.subcategoryId)?.name ?? ''
          : '';
        const haystack = `${tx.description} ${cat} ${sub}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    accountTransactions,
    listScope,
    range,
    categoryFilter,
    query,
    categoriesById,
    subcategoriesById,
  ]);

  const groupedByDate = useMemo(() => {
    const groups: Array<{ date: string; items: Transaction[] }> = [];
    for (const tx of filteredTransactions) {
      const last = groups[groups.length - 1];
      if (last && last.date === tx.date) {
        last.items.push(tx);
      } else {
        groups.push({ date: tx.date, items: [tx] });
      }
    }
    return groups;
  }, [filteredTransactions]);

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
                {account.name}
              </h1>
              {isUsd && <span className="currency-badge">USD</span>}
            </div>
            <div className="text-muted" style={{ fontSize: 12 }}>
              {isCard ? 'Tarjeta de crédito' : 'Banco'}
              {account.archived ? ' · Archivada' : ''}
            </div>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn-icon"
            aria-label="Editar cuenta"
            onClick={() => onEditAccount(account)}
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onNewTransaction(account.id)}
          >
            <Plus size={15} />
            Mover
          </button>
        </div>
      </header>

      {/* Full-color Balance Header Card */}
      <section
        className="ledger-box"
        style={{
          padding: 16,
          backgroundColor: account.color,
          borderColor: 'rgba(0,0,0,0.08)',
          color: '#FFFFFF',
        }}
      >
        <div
          className="portfolio-net-label"
          style={{ color: 'rgba(255,255,255,0.82)' }}
        >
          {isCard ? 'Balance de tarjeta' : 'Balance total'}
        </div>
        <div className="portfolio-net-value amount" style={{ color: '#FFFFFF' }}>
          {formatMoney(balance, account.currency)}
        </div>
        {isUsd && usdBasis && usdBasis.copBasis !== 0 && (
          <div
            className="mono"
            style={{
              fontSize: 13,
              marginTop: 6,
              color: 'rgba(255,255,255,0.88)',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            <div>Costo real: {formatMoney(usdBasis.copBasis, 'COP')}</div>
            {usdBasis.weightedAvgRate && (
              <div>Tasa efectiva: {formatRate(usdBasis.weightedAvgRate)}</div>
            )}
          </div>
        )}
      </section>

      {/* USD Cost vs Spending Breakdown (1 datum per row) */}
      {isUsd && usdBasis && (usdBasis.purchasedUsd > 0 || usdBasis.freeUsd > 0 || usdBasis.totalSpentUsd > 0) && (
        <section className="kv-list" aria-label="Resumen de tasa y gastos en dólares">
          {usdBasis.purchaseAvgRate !== null && (
            <div className="kv-row">
              <span className="kv-label">Tasa promedio compra</span>
              <div className="kv-value-col">
                <div className="kv-value amount" style={{ fontSize: 15 }}>
                  {formatRate(usdBasis.purchaseAvgRate)}
                </div>
                <div className="kv-sub text-muted mono">
                  {formatMoney(usdBasis.purchasedUsd, 'USD')} comprados
                </div>
              </div>
            </div>
          )}

          {usdBasis.freeUsd > 0 && (
            <div className="kv-row">
              <span className="kv-label">Dólares gratis ($ 0)</span>
              <div className="kv-value-col">
                <div className="kv-value amount text-income" style={{ fontSize: 15 }}>
                  +{formatMoney(usdBasis.freeUsd, 'USD')}
                </div>
              </div>
            </div>
          )}

          {usdBasis.weightedAvgRate !== null && usdBasis.freeUsd > 0 && (
            <div className="kv-row">
              <span className="kv-label">Tasa efectiva real</span>
              <div className="kv-value-col">
                <div className="kv-value amount" style={{ fontSize: 15 }}>
                  {formatRate(usdBasis.weightedAvgRate)}
                </div>
              </div>
            </div>
          )}

          {usdBasis.totalSpentUsd > 0 && (
            <div className="kv-row">
              <span className="kv-label">Total gastado en USD</span>
              <div className="kv-value-col">
                <div className="kv-value amount text-expense" style={{ fontSize: 15 }}>
                  -{formatMoney(usdBasis.totalSpentUsd, 'USD')}
                </div>
                {usdBasis.totalSpentCostCop > 0 && (
                  <div className="kv-sub text-muted mono">
                    Costo real {formatMoney(usdBasis.totalSpentCostCop, 'COP')}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Period selector & Income/Expense summary */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <SegmentedControl
          value={periodKind}
          onChange={setPeriodKind}
          options={[
            { value: 'week', label: 'Semana' },
            { value: 'month', label: 'Mes' },
            { value: 'year', label: 'Año' },
          ]}
        />

        <div className="period-nav">
          <button
            type="button"
            className="btn-icon"
            style={{ width: 32, height: 32, border: 'none' }}
            aria-label="Periodo anterior"
            onClick={() =>
              setAnchorIso((prev) => shiftPeriodAnchor(periodKind, prev, -1))
            }
          >
            <ChevronLeft size={16} />
          </button>
          <span className="period-nav-label">
            {formatPeriodLabel(periodKind, anchorIso)}
          </span>
          <button
            type="button"
            className="btn-icon"
            style={{ width: 32, height: 32, border: 'none' }}
            aria-label="Siguiente periodo"
            onClick={() =>
              setAnchorIso((prev) => shiftPeriodAnchor(periodKind, prev, 1))
            }
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div className="kv-list">
          <div className="kv-row">
            <span className="kv-label">Ingresos</span>
            <div className="kv-value-col">
              <div className="kv-value amount text-income">
                +{formatMoney(periodTotals.incomeNative, account.currency)}
              </div>
            </div>
          </div>

          <div className="kv-row">
            <span className="kv-label">Egresos</span>
            <div className="kv-value-col">
              <div className="kv-value amount text-expense">
                -{formatMoney(periodTotals.expenseNative, account.currency)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Account-scoped Automatics */}
      <AutomaticsSection
        rules={dataset.recurringRules}
        accountsById={accountsById}
        accountId={account.id}
        onAdd={() => onNewTransaction(account.id, { startAsAutomatic: true })}
        onSelectRule={onSelectRule}
      />

      {/* Search + Filter */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row-between">
          <div className="section-label">
            <span>Movimientos</span>
            <span className="count-tag">{filteredTransactions.length}</span>
          </div>
          <div className="row-gap" style={{ gap: 4 }}>
            <button
              type="button"
              className={`chip ${listScope === 'period' ? 'selected' : ''}`}
              style={{ padding: '3px 8px', fontSize: 11.5 }}
              onClick={() => setListScope('period')}
            >
              Periodo
            </button>
            <button
              type="button"
              className={`chip ${listScope === 'all' ? 'selected' : ''}`}
              style={{ padding: '3px 8px', fontSize: 11.5 }}
              onClick={() => setListScope('all')}
            >
              Todos
            </button>
          </div>
        </div>

        <div className="filter-bar">
          <div className="search-wrap">
            <Search size={15} />
            <input
              type="search"
              className="search-input"
              placeholder="Buscar..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <select
            className="select"
            style={{ width: 136, height: 38, fontSize: 13 }}
            aria-label="Filtrar por categoría"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="all">Todas</option>
            <option value="transfer">Transferencias</option>
            {dataset.categories
              .filter((c) => !c.archived)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </div>

        {groupedByDate.length === 0 ? (
          <div className="empty-state">Sin movimientos</div>
        ) : (
          groupedByDate.map((group) => (
            <div key={group.date} className="tx-date-group">
              <div className="tx-date-heading">
                <span>{formatDisplayDate(group.date)}</span>
              </div>
              <div className="tx-list">
                {group.items.map((tx) => (
                  <TransactionRow
                    key={tx.id}
                    transaction={tx}
                    accountsById={accountsById}
                    categoriesById={categoriesById}
                    subcategoriesById={subcategoriesById}
                    perspectiveAccountId={account.id}
                    onSelect={onSelectTransaction}
                  />
                ))}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
};
