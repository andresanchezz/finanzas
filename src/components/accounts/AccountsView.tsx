import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, CreditCard, Landmark, Plus } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { computeUsdStagedBasis, type UsdStagedBasis } from '../../lib/finance';
import { formatMoney } from '../../lib/format';
import type { Account, AccountType, Debt, RecurringRule } from '../../types/finance';
import { DebtsSection } from '../debts/DebtsSection';
import { AutomaticsSection } from '../transactions/AutomaticsSection';
import { AccountCard } from './AccountCard';

interface AccountsViewProps {
  onOpenAccount: (account: Account) => void;
  onCreateAccount: (type: AccountType) => void;
  onCreateAutomatic: () => void;
  onEditRule: (rule: RecurringRule) => void;
  onCreateDebt: () => void;
  onOpenDebt: (debt: Debt) => void;
  onAddDebtPayment: (debt: Debt) => void;
}

export const AccountsView: React.FC<AccountsViewProps> = ({
  onOpenAccount,
  onCreateAccount,
  onCreateAutomatic,
  onEditRule,
  onCreateDebt,
  onOpenDebt,
  onAddDebtPayment,
}) => {
  const { dataset, balances, portfolio } = useFinance();
  const [showArchived, setShowArchived] = useState(false);

  const accountsById = useMemo(
    () => new Map(dataset.accounts.map((a) => [a.id, a])),
    [dataset.accounts],
  );

  const usdBasisById = useMemo(() => {
    const map = new Map<string, UsdStagedBasis>();
    for (const acc of dataset.accounts) {
      if (acc.currency === 'USD') {
        map.set(acc.id, computeUsdStagedBasis(acc, dataset.transactions));
      }
    }
    return map;
  }, [dataset.accounts, dataset.transactions]);

  const { banks, creditCards, archived } = useMemo(() => {
    const b: Account[] = [];
    const c: Account[] = [];
    const arch: Account[] = [];
    for (const acc of dataset.accounts) {
      if (acc.archived) {
        arch.push(acc);
      } else if (acc.type === 'bank') {
        b.push(acc);
      } else {
        c.push(acc);
      }
    }
    b.sort((x, y) => x.sortOrder - y.sortOrder);
    c.sort((x, y) => x.sortOrder - y.sortOrder);
    return { banks: b, creditCards: c, archived: arch };
  }, [dataset.accounts]);

  return (
    <div className="view-enter">
      <header className="top-header">
        <h1 className="page-title">Cuentas</h1>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => onCreateAccount('bank')}
          >
            <Plus size={15} />
            Cuenta
          </button>
        </div>
      </header>

      {/* Consolidated Summary (COP only, 1 datum per row) */}
      <section className="kv-list" aria-label="Resumen total">
        <div className="kv-row is-primary">
          <span className="kv-label">Neto real (COP)</span>
          <div className="kv-value-col">
            <div
              className={`kv-value amount ${
                portfolio.netWorthCop < 0 ? 'text-expense' : ''
              }`}
            >
              {formatMoney(portfolio.netWorthCop, 'COP')}
            </div>
          </div>
        </div>

        <div className="kv-row">
          <span className="kv-label">En bancos</span>
          <div className="kv-value-col">
            <div className="kv-value amount">
              {formatMoney(portfolio.banksCop, 'COP')}
            </div>
          </div>
        </div>

        <div className="kv-row">
          <span className="kv-label">
            {portfolio.creditCardsCop > 0 ? 'Saldo a favor tarjetas' : 'Deuda tarjetas'}
          </span>
          <div className="kv-value-col">
            <div
              className={`kv-value amount ${
                portfolio.creditCardsCop < 0
                  ? 'text-expense'
                  : portfolio.creditCardsCop > 0
                    ? 'text-income'
                    : ''
              }`}
            >
              {formatMoney(portfolio.creditCardsCop, 'COP', {
                showSign: portfolio.creditCardsCop > 0,
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Separate USD Balance Summary below COP (100% apart, shown when USD accounts exist) */}
      {portfolio.hasUsdAccounts && (
        <section className="kv-list" aria-label="Resumen total en dólares">
          <div className="kv-row is-primary">
            <span className="kv-label">
              {portfolio.hasUsdCreditCards ? 'Neto real (USD)' : 'Balance total (USD)'}
            </span>
            <div className="kv-value-col">
              <div
                className={`kv-value amount ${
                  portfolio.netWorthUsd < 0 ? 'text-expense' : ''
                }`}
              >
                {formatMoney(portfolio.netWorthUsd, 'USD')}
              </div>
            </div>
          </div>

          {portfolio.hasUsdCreditCards && (
            <>
              <div className="kv-row">
                <span className="kv-label">En bancos (USD)</span>
                <div className="kv-value-col">
                  <div className="kv-value amount">
                    {formatMoney(portfolio.banksUsd, 'USD')}
                  </div>
                </div>
              </div>

              <div className="kv-row">
                <span className="kv-label">
                  {portfolio.creditCardsUsd > 0
                    ? 'Saldo a favor tarjetas (USD)'
                    : 'Deuda tarjetas (USD)'}
                </span>
                <div className="kv-value-col">
                  <div
                    className={`kv-value amount ${
                      portfolio.creditCardsUsd < 0
                        ? 'text-expense'
                        : portfolio.creditCardsUsd > 0
                          ? 'text-income'
                          : ''
                    }`}
                  >
                    {formatMoney(portfolio.creditCardsUsd, 'USD', {
                      showSign: portfolio.creditCardsUsd > 0,
                    })}
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      )}

      {/* Fixed Automatics Block right above accounts list */}
      <AutomaticsSection
        rules={dataset.recurringRules}
        accountsById={accountsById}
        onAdd={onCreateAutomatic}
        onSelectRule={onEditRule}
      />

      {/* Banks Section */}
      <section aria-label="Bancos">
        <div className="section-header">
          <div className="section-label">
            <Landmark size={13} />
            <span>Bancos</span>
            <span className="count-tag">{banks.length}</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ height: 28 }}
            onClick={() => onCreateAccount('bank')}
          >
            <Plus size={14} />
            Banco
          </button>
        </div>

        {banks.length === 0 ? (
          <div className="empty-state">Sin bancos</div>
        ) : (
          <div className="accounts-stack">
            {banks.map((acc) => (
              <AccountCard
                key={acc.id}
                account={acc}
                balance={balances.get(acc.id) ?? acc.initialBalance}
                usdBasis={usdBasisById.get(acc.id)}
                onOpen={onOpenAccount}
              />
            ))}
          </div>
        )}
      </section>

      {/* Credit Cards Section directly underneath Banks */}
      <section aria-label="Tarjetas de crédito">
        <div className="section-header">
          <div className="section-label">
            <CreditCard size={13} />
            <span>Tarjetas de crédito</span>
            <span className="count-tag">{creditCards.length}</span>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ height: 28 }}
            onClick={() => onCreateAccount('credit_card')}
          >
            <Plus size={14} />
            Tarjeta
          </button>
        </div>

        {creditCards.length === 0 ? (
          <div className="empty-state">Sin tarjetas</div>
        ) : (
          <div className="accounts-stack">
            {creditCards.map((acc) => (
              <AccountCard
                key={acc.id}
                account={acc}
                balance={balances.get(acc.id) ?? acc.initialBalance}
                usdBasis={usdBasisById.get(acc.id)}
                onOpen={onOpenAccount}
              />
            ))}
          </div>
        )}
      </section>

      {/* Debts (own ledger, completely separate from bank/card balances unless opted in) */}
      <DebtsSection
        onAdd={onCreateDebt}
        onOpenDebt={onOpenDebt}
        onAddPayment={onAddDebtPayment}
      />

      {/* Archived Accounts toggle if any exist */}
      {archived.length > 0 && (
        <section>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowArchived((prev) => !prev)}
          >
            {showArchived ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            Archivadas ({archived.length})
          </button>
          {showArchived && (
            <div className="accounts-stack" style={{ marginTop: 8, opacity: 0.72 }}>
              {archived.map((acc) => (
                <AccountCard
                  key={acc.id}
                  account={acc}
                  balance={balances.get(acc.id) ?? acc.initialBalance}
                  usdBasis={usdBasisById.get(acc.id)}
                  onOpen={onOpenAccount}
                />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
