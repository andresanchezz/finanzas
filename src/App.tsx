import React, { useMemo, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { AccountDetailView } from './components/accounts/AccountDetailView';
import { AccountFormModal } from './components/accounts/AccountFormModal';
import { AccountsView } from './components/accounts/AccountsView';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { CategoriesView } from './components/categories/CategoriesView';
import { DebtDetailView } from './components/debts/DebtDetailView';
import { DebtFormModal } from './components/debts/DebtFormModal';
import { DebtPaymentModal } from './components/debts/DebtPaymentModal';
import { BottomNav, type NavTab } from './components/layout/BottomNav';
import { SettingsView } from './components/settings/SettingsView';
import {
  TransactionFormModal,
  type TransactionModalPreset,
} from './components/transactions/TransactionFormModal';
import { AlertBanner } from './components/ui/AlertBanner';
import { FeedbackProvider } from './context/FeedbackContext';
import { FinanceProvider, useFinance } from './context/FinanceContext';
import type {
  Account,
  AccountType,
  Debt,
  RecurringRule,
  Transaction,
} from './types/finance';

const AppWorkspace: React.FC = () => {
  const {
    isSupabaseReady,
    authLoading,
    user,
    dataset,
    error,
  } = useFinance();

  const [tab, setTab] = useState<NavTab>('accounts');
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [selectedDebtId, setSelectedDebtId] = useState<string | null>(null);

  // Account modal state
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [defaultAccountType, setDefaultAccountType] = useState<AccountType>('bank');

  // Transaction / Automatic modal state
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [editingRule, setEditingRule] = useState<RecurringRule | null>(null);
  const [txPreset, setTxPreset] = useState<TransactionModalPreset | null>(null);

  // Debt modals state
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [paymentDebtId, setPaymentDebtId] = useState<string | null>(null);
  const [paymentPrefillFull, setPaymentPrefillFull] = useState(false);

  const paymentDebt = useMemo(
    () => dataset.debts.find((d) => d.id === paymentDebtId) ?? null,
    [dataset.debts, paymentDebtId],
  );

  const selectedAccount = useMemo(
    () => dataset.accounts.find((a) => a.id === selectedAccountId) ?? null,
    [dataset.accounts, selectedAccountId],
  );

  const selectedDebt = useMemo(
    () => dataset.debts.find((d) => d.id === selectedDebtId) ?? null,
    [dataset.debts, selectedDebtId],
  );

  if (authLoading) {
    return (
      <div className="app-shell">
        <div
          className="app-main"
          style={{ alignItems: 'center', justifyContent: 'center' }}
        >
          <span className="text-muted">Cargando...</span>
        </div>
      </div>
    );
  }

  if (!isSupabaseReady || !user) {
    return <AuthScreen />;
  }

  const openNewTx = (preset?: TransactionModalPreset) => {
    setEditingTx(null);
    setEditingRule(null);
    setTxPreset(preset ?? null);
    setTxModalOpen(true);
  };

  const openEditTx = (tx: Transaction) => {
    setEditingTx(tx);
    setEditingRule(null);
    setTxPreset(null);
    setTxModalOpen(true);
  };

  const openEditRule = (rule: RecurringRule) => {
    setEditingTx(null);
    setEditingRule(rule);
    setTxPreset(null);
    setTxModalOpen(true);
  };

  const openNewAccount = (type: AccountType) => {
    setEditingAccount(null);
    setDefaultAccountType(type);
    setAccountModalOpen(true);
  };

  const openEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setDefaultAccountType(acc.type);
    setAccountModalOpen(true);
  };

  const openDebtPayment = (debt: Debt, prefillFull = false) => {
    setPaymentDebtId(debt.id);
    setPaymentPrefillFull(prefillFull);
  };

  return (
    <div className="app-shell">
      <main className="app-main">
        {error && <AlertBanner tone="error">{error}</AlertBanner>}

        {tab === 'accounts' &&
          (selectedAccount ? (
            <AccountDetailView
              account={selectedAccount}
              onBack={() => setSelectedAccountId(null)}
              onEditAccount={openEditAccount}
              onNewTransaction={(accountId, extra) =>
                openNewTx({ accountId, ...extra })
              }
              onSelectTransaction={openEditTx}
              onSelectRule={openEditRule}
            />
          ) : selectedDebt ? (
            <DebtDetailView
              debt={selectedDebt}
              onBack={() => setSelectedDebtId(null)}
              onEditDebt={(debt) => {
                setEditingDebt(debt);
                setDebtModalOpen(true);
              }}
              onAddPayment={openDebtPayment}
            />
          ) : (
            <AccountsView
              onOpenAccount={(acc) => {
                setSelectedDebtId(null);
                setSelectedAccountId(acc.id);
              }}
              onCreateAccount={openNewAccount}
              onCreateAutomatic={() => openNewTx({ startAsAutomatic: true })}
              onEditRule={openEditRule}
              onCreateDebt={() => {
                setEditingDebt(null);
                setDebtModalOpen(true);
              }}
              onOpenDebt={(debt) => {
                setSelectedAccountId(null);
                setSelectedDebtId(debt.id);
              }}
              onAddDebtPayment={(debt) => openDebtPayment(debt, false)}
            />
          ))}

        {tab === 'analytics' && (
          <AnalyticsView
            onSelectTransaction={openEditTx}
            onAddOnDate={(dateIso, accountId) =>
              openNewTx({ date: dateIso, accountId })
            }
          />
        )}

        {tab === 'categories' && <CategoriesView />}

        {tab === 'settings' && <SettingsView />}
      </main>

      <BottomNav
        activeTab={tab}
        onChangeTab={(next) => {
          setTab(next);
          setSelectedAccountId(null);
          setSelectedDebtId(null);
        }}
        onQuickAdd={() =>
          openNewTx(selectedAccount ? { accountId: selectedAccount.id } : undefined)
        }
      />

      <AccountFormModal
        open={accountModalOpen}
        editingAccount={editingAccount}
        defaultType={defaultAccountType}
        onClose={() => setAccountModalOpen(false)}
        onArchived={() => setSelectedAccountId(null)}
      />

      <TransactionFormModal
        open={txModalOpen}
        editingTransaction={editingTx}
        editingRule={editingRule}
        preset={txPreset}
        onClose={() => setTxModalOpen(false)}
      />

      <DebtFormModal
        open={debtModalOpen}
        editingDebt={editingDebt}
        onClose={() => setDebtModalOpen(false)}
        onOpenPayment={openDebtPayment}
        onDeleted={() => setSelectedDebtId(null)}
      />

      <DebtPaymentModal
        open={Boolean(paymentDebt)}
        debt={paymentDebt}
        prefillFull={paymentPrefillFull}
        onClose={() => {
          setPaymentDebtId(null);
          setPaymentPrefillFull(false);
        }}
      />
    </div>
  );
};

export const App: React.FC = () => (
  <FeedbackProvider>
    <FinanceProvider>
      <AppWorkspace />
    </FinanceProvider>
  </FeedbackProvider>
);

export default App;
