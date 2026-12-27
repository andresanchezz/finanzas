import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { User } from '@supabase/supabase-js';
import { DEFAULT_USD_RATE } from '../data/defaults';
import type { FinanceRepository } from '../data/repository';
import { SupabaseFinanceRepository } from '../data/supabaseRepository';
import { todayIso } from '../lib/dates';
import {
  computeAllBalances,
  computePortfolioSummary,
  type PortfolioSummary,
} from '../lib/finance';
import { roundMoney } from '../lib/format';
import { collectDueAutomaticTransactions } from '../lib/recurring';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  Account,
  AccountInput,
  Category,
  CategoryInput,
  Debt,
  DebtInput,
  FinanceDataset,
  RecurringRule,
  RecurringRuleInput,
  Subcategory,
  SubcategoryInput,
  ThemePreference,
  Transaction,
  TransactionInput,
  UserSettings,
} from '../types/finance';
import { useFeedback } from './FeedbackContext';

const EMPTY_DATASET: FinanceDataset = {
  settings: { defaultUsdRate: DEFAULT_USD_RATE, theme: 'system' },
  accounts: [],
  categories: [],
  subcategories: [],
  recurringRules: [],
  transactions: [],
  debts: [],
};

function sortDebts(list: Debt[]): Debt[] {
  return list.slice().sort((a, b) => {
    if (a.settled !== b.settled) return a.settled ? 1 : -1;
    return a.date === b.date
      ? b.createdAt.localeCompare(a.createdAt)
      : b.date.localeCompare(a.date);
  });
}

function tempId(): string {
  return `temp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sortTransactions(list: Transaction[]): Transaction[] {
  return list
    .slice()
    .sort((a, b) =>
      a.date === b.date
        ? b.createdAt.localeCompare(a.createdAt)
        : b.date.localeCompare(a.date),
    );
}

function applyThemeToDocument(theme: ThemePreference) {
  try {
    localStorage.setItem('finanzas_theme', theme);
    const isDark =
      theme === 'dark' ||
      (theme === 'system' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    const meta = document.getElementById('theme-color-meta');
    if (meta) meta.setAttribute('content', isDark ? '#0E0F11' : '#F5F4EF');
  } catch {
    // Ignore restricted storage environments
  }
}

interface FinanceContextValue {
  isSupabaseReady: boolean;
  authLoading: boolean;
  dataLoading: boolean;
  user: User | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;

  dataset: FinanceDataset;
  balances: Map<string, number>;
  portfolio: PortfolioSummary;
  error: string | null;
  reload: () => Promise<void>;

  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  createAccount: (input: AccountInput) => Promise<Account>;
  updateAccount: (id: string, patch: Partial<AccountInput>) => Promise<Account>;
  createCategory: (input: CategoryInput) => Promise<Category>;
  updateCategory: (id: string, patch: Partial<CategoryInput>) => Promise<Category>;
  createSubcategory: (input: SubcategoryInput) => Promise<Subcategory>;
  updateSubcategory: (id: string, patch: Partial<SubcategoryInput>) => Promise<Subcategory>;
  createTransaction: (
    input: TransactionInput,
    options?: { silent?: boolean },
  ) => Promise<Transaction>;
  updateTransaction: (id: string, patch: Partial<TransactionInput>) => Promise<Transaction>;
  deleteTransaction: (id: string, options?: { silent?: boolean }) => Promise<void>;
  createRecurringRule: (
    input: RecurringRuleInput,
    runImmediatelyIfDue?: boolean,
  ) => Promise<RecurringRule>;
  updateRecurringRule: (
    id: string,
    patch: Partial<RecurringRuleInput>,
  ) => Promise<RecurringRule>;
  deleteRecurringRule: (id: string) => Promise<void>;
  runRecurringRuleNow: (rule: RecurringRule) => Promise<void>;
  createDebt: (input: DebtInput) => Promise<Debt>;
  updateDebt: (id: string, patch: Partial<DebtInput>, toastMessage?: string) => Promise<Debt>;
  deleteDebt: (id: string) => Promise<void>;
  restoreBackup: (backup: FinanceDataset, successMessage?: string) => Promise<void>;
}

const FinanceContext = createContext<FinanceContextValue | null>(null);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { showToast } = useFeedback();
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [dataLoading, setDataLoading] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [dataset, setDataset] = useState<FinanceDataset>(EMPTY_DATASET);
  const datasetRef = useRef<FinanceDataset>(EMPTY_DATASET);
  datasetRef.current = dataset;

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }
    let mounted = true;
    const client = supabase;

    // Ask browser to preserve localStorage under storage pressure (mobile/PWA)
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      void navigator.storage.persist().catch(() => {});
    }

    client.auth.startAutoRefresh();
    client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setUser(data.session?.user ?? null);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      setUser(session?.user ?? null);
      setAuthLoading(false);
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        client.auth.startAutoRefresh();
        void client.auth.getSession();
      } else {
        client.auth.stopAutoRefresh();
      }
    };

    const handleOnline = () => {
      client.auth.startAutoRefresh();
      void client.auth.getSession();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  useEffect(() => {
    applyThemeToDocument(dataset.settings.theme);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if (dataset.settings.theme === 'system') applyThemeToDocument('system');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [dataset.settings.theme]);

  const repo: FinanceRepository | null = useMemo(() => {
    if (isSupabaseConfigured && supabase && user) {
      return new SupabaseFinanceRepository(supabase, user.id);
    }
    return null;
  }, [user]);

  const loadAndSync = useCallback(
    async (activeRepo: FinanceRepository) => {
      setDataLoading(true);
      setError(null);
      try {
        let loaded = await activeRepo.loadAll();
        loaded = await activeRepo.seedDefaultCategoriesIfEmpty(loaded);

        const plan = collectDueAutomaticTransactions(
          loaded.recurringRules,
          loaded.transactions,
          loaded.accounts,
          todayIso(),
        );

        if (plan.transactionsToCreate.length > 0 || plan.ruleUpdates.length > 0) {
          const { created, updatedRules } = await activeRepo.applyDueRecurring(
            plan.transactionsToCreate,
            plan.ruleUpdates,
          );
          const updatedRuleMap = new Map(updatedRules.map((r) => [r.id, r]));
          loaded = {
            ...loaded,
            recurringRules: loaded.recurringRules.map(
              (r) => updatedRuleMap.get(r.id) ?? r,
            ),
            transactions: sortTransactions([...created, ...loaded.transactions]),
          };
          if (created.length > 0) {
            showToast(
              created.length === 1
                ? '1 movimiento automático registrado'
                : `${created.length} movimientos automáticos registrados`,
              'success',
            );
          }
        }

        setDataset(loaded);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error cargando datos';
        setError(msg);
        showToast(msg, 'error');
      } finally {
        setDataLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (!repo) {
      setDataset(EMPTY_DATASET);
      return;
    }
    void loadAndSync(repo);
  }, [repo, loadAndSync]);

  const requireRepo = useCallback((): FinanceRepository => {
    if (!repo) throw new Error('No hay conexión activa con la base de datos.');
    return repo;
  }, [repo]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase no está configurado.');
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) throw new Error(err.message);
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setDataset(EMPTY_DATASET);
    showToast('Sesión cerrada');
  }, [showToast]);

  const reload = useCallback(async () => {
    if (!repo) return;
    await loadAndSync(repo);
  }, [repo, loadAndSync]);

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      const r = requireRepo();
      const prevSettings = datasetRef.current.settings;
      const next: UserSettings = { ...prevSettings, ...patch };
      setDataset((prev) => ({ ...prev, settings: next }));
      try {
        await r.saveSettings(next);
      } catch (err) {
        setDataset((prev) => ({ ...prev, settings: prevSettings }));
        const msg = err instanceof Error ? err.message : 'No se pudo guardar la configuración';
        showToast(msg, 'error');
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const createAccount = useCallback(
    async (input: AccountInput) => {
      const r = requireRepo();
      const optimistic: Account = {
        ...input,
        id: tempId(),
        createdAt: new Date().toISOString(),
      };
      setDataset((prev) => ({ ...prev, accounts: [...prev.accounts, optimistic] }));
      showToast('Cuenta creada', 'success');
      try {
        const created = await r.createAccount(input);
        setDataset((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) => (a.id === optimistic.id ? created : a)),
        }));
        return created;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          accounts: prev.accounts.filter((a) => a.id !== optimistic.id),
        }));
        showToast(
          err instanceof Error ? err.message : 'Error al crear la cuenta',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const updateAccount = useCallback(
    async (id: string, patch: Partial<AccountInput>) => {
      const r = requireRepo();
      const previous = datasetRef.current.accounts.find((a) => a.id === id);
      if (!previous) throw new Error('Cuenta no encontrada');

      setDataset((prev) => ({
        ...prev,
        accounts: prev.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      }));
      showToast(
        patch.archived === true
          ? 'Cuenta archivada'
          : patch.archived === false
            ? 'Cuenta restaurada'
            : 'Cuenta actualizada',
        'success',
      );

      try {
        const updated = await r.updateAccount(id, patch);
        setDataset((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) => (a.id === id ? updated : a)),
        }));
        return updated;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          accounts: prev.accounts.map((a) => (a.id === id ? previous : a)),
        }));
        showToast(
          err instanceof Error ? err.message : 'Error al actualizar la cuenta',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const createCategory = useCallback(
    async (input: CategoryInput) => {
      const r = requireRepo();
      const optimistic: Category = {
        ...input,
        id: tempId(),
        createdAt: new Date().toISOString(),
      };
      setDataset((prev) => ({ ...prev, categories: [...prev.categories, optimistic] }));
      showToast('Categoría creada', 'success');
      try {
        const created = await r.createCategory(input);
        setDataset((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === optimistic.id ? created : c)),
        }));
        return created;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          categories: prev.categories.filter((c) => c.id !== optimistic.id),
        }));
        showToast(
          err instanceof Error ? err.message : 'Error al crear la categoría',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const updateCategory = useCallback(
    async (id: string, patch: Partial<CategoryInput>) => {
      const r = requireRepo();
      const previous = datasetRef.current.categories.find((c) => c.id === id);
      if (!previous) throw new Error('Categoría no encontrada');

      setDataset((prev) => ({
        ...prev,
        categories: prev.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
      showToast(
        patch.archived === true
          ? 'Categoría archivada'
          : patch.archived === false
            ? 'Categoría restaurada'
            : 'Categoría actualizada',
        'success',
      );
      try {
        const updated = await r.updateCategory(id, patch);
        setDataset((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === id ? updated : c)),
        }));
        return updated;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          categories: prev.categories.map((c) => (c.id === id ? previous : c)),
        }));
        showToast(
          err instanceof Error ? err.message : 'Error al actualizar la categoría',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const createSubcategory = useCallback(
    async (input: SubcategoryInput) => {
      const r = requireRepo();
      const optimistic: Subcategory = {
        ...input,
        id: tempId(),
        createdAt: new Date().toISOString(),
      };
      setDataset((prev) => ({
        ...prev,
        subcategories: [...prev.subcategories, optimistic],
      }));
      showToast('Subcategoría creada', 'success');
      try {
        const created = await r.createSubcategory(input);
        setDataset((prev) => ({
          ...prev,
          subcategories: prev.subcategories.map((s) =>
            s.id === optimistic.id ? created : s,
          ),
        }));
        return created;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          subcategories: prev.subcategories.filter((s) => s.id !== optimistic.id),
        }));
        showToast(
          err instanceof Error ? err.message : 'Error al crear la subcategoría',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const updateSubcategory = useCallback(
    async (id: string, patch: Partial<SubcategoryInput>) => {
      const r = requireRepo();
      const previous = datasetRef.current.subcategories.find((s) => s.id === id);
      if (!previous) throw new Error('Subcategoría no encontrada');

      setDataset((prev) => ({
        ...prev,
        subcategories: prev.subcategories.map((s) =>
          s.id === id ? { ...s, ...patch } : s,
        ),
      }));
      showToast(
        patch.archived === true
          ? 'Subcategoría archivada'
          : patch.archived === false
            ? 'Subcategoría restaurada'
            : 'Subcategoría actualizada',
        'success',
      );
      try {
        const updated = await r.updateSubcategory(id, patch);
        setDataset((prev) => ({
          ...prev,
          subcategories: prev.subcategories.map((s) => (s.id === id ? updated : s)),
        }));
        return updated;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          subcategories: prev.subcategories.map((s) => (s.id === id ? previous : s)),
        }));
        showToast(
          err instanceof Error ? err.message : 'Error al actualizar la subcategoría',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const createTransaction = useCallback(
    async (input: TransactionInput, options?: { silent?: boolean }) => {
      const r = requireRepo();
      const optimistic: Transaction = {
        ...input,
        id: tempId(),
        createdAt: new Date().toISOString(),
      };

      setDataset((prev) => ({
        ...prev,
        transactions: sortTransactions([optimistic, ...prev.transactions]),
      }));
      if (!options?.silent) showToast('Movimiento guardado', 'success');

      try {
        const created = await r.createTransaction(input);
        setDataset((prev) => ({
          ...prev,
          transactions: sortTransactions(
            prev.transactions.map((t) => (t.id === optimistic.id ? created : t)),
          ),
        }));
        return created;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          transactions: prev.transactions.filter((t) => t.id !== optimistic.id),
        }));
        showToast(
          err instanceof Error ? err.message : 'No se pudo guardar el movimiento',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const updateTransaction = useCallback(
    async (id: string, patch: Partial<TransactionInput>) => {
      const r = requireRepo();
      const previous = datasetRef.current.transactions.find((t) => t.id === id);
      if (!previous) throw new Error('Movimiento no encontrado');

      setDataset((prev) => ({
        ...prev,
        transactions: sortTransactions(
          prev.transactions.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        ),
      }));
      showToast('Movimiento actualizado', 'success');

      try {
        const updated = await r.updateTransaction(id, patch);
        setDataset((prev) => ({
          ...prev,
          transactions: sortTransactions(
            prev.transactions.map((t) => (t.id === id ? updated : t)),
          ),
        }));
        return updated;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          transactions: sortTransactions(
            prev.transactions.map((t) => (t.id === id ? previous : t)),
          ),
        }));
        showToast(
          err instanceof Error ? err.message : 'No se pudo actualizar el movimiento',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const deleteTransaction = useCallback(
    async (id: string, options?: { silent?: boolean }) => {
      const r = requireRepo();
      const previous = datasetRef.current.transactions.find((t) => t.id === id);
      if (!previous) return;

      setDataset((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== id),
      }));
      if (!options?.silent) showToast('Movimiento eliminado');

      try {
        await r.deleteTransaction(id);
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          transactions: sortTransactions([previous, ...prev.transactions]),
        }));
        showToast(
          err instanceof Error ? err.message : 'No se pudo eliminar el movimiento',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const createRecurringRule = useCallback(
    async (input: RecurringRuleInput, runImmediatelyIfDue = true) => {
      const r = requireRepo();
      const optimisticRule: RecurringRule = {
        ...input,
        id: tempId(),
        createdAt: new Date().toISOString(),
      };
      setDataset((prev) => ({
        ...prev,
        recurringRules: [...prev.recurringRules, optimisticRule],
      }));

      try {
        let createdRule = await r.createRecurringRule(input);
        let newTransactions: Transaction[] = [];

        if (
          runImmediatelyIfDue &&
          createdRule.active &&
          createdRule.nextRunDate <= todayIso()
        ) {
          const plan = collectDueAutomaticTransactions(
            [createdRule],
            datasetRef.current.transactions,
            datasetRef.current.accounts,
            todayIso(),
          );
          if (plan.transactionsToCreate.length > 0 || plan.ruleUpdates.length > 0) {
            const applied = await r.applyDueRecurring(
              plan.transactionsToCreate,
              plan.ruleUpdates,
            );
            newTransactions = applied.created;
            if (applied.updatedRules[0]) createdRule = applied.updatedRules[0];
          }
        }

        setDataset((prev) => ({
          ...prev,
          recurringRules: prev.recurringRules.map((rule) =>
            rule.id === optimisticRule.id ? createdRule : rule,
          ),
          transactions:
            newTransactions.length > 0
              ? sortTransactions([...newTransactions, ...prev.transactions])
              : prev.transactions,
        }));
        showToast(
          newTransactions.length > 0
            ? 'Automático creado y registrado hoy'
            : 'Movimiento automático programado',
          'success',
        );
        return createdRule;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          recurringRules: prev.recurringRules.filter(
            (rule) => rule.id !== optimisticRule.id,
          ),
        }));
        showToast(
          err instanceof Error ? err.message : 'No se pudo guardar el automático',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const updateRecurringRule = useCallback(
    async (id: string, patch: Partial<RecurringRuleInput>) => {
      const r = requireRepo();
      const previous = datasetRef.current.recurringRules.find((rule) => rule.id === id);
      if (!previous) throw new Error('Movimiento automático no encontrado');

      setDataset((prev) => ({
        ...prev,
        recurringRules: prev.recurringRules.map((rule) =>
          rule.id === id ? { ...rule, ...patch } : rule,
        ),
      }));
      showToast('Automático actualizado', 'success');

      try {
        const updated = await r.updateRecurringRule(id, patch);
        setDataset((prev) => ({
          ...prev,
          recurringRules: prev.recurringRules.map((rule) =>
            rule.id === id ? updated : rule,
          ),
        }));
        return updated;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          recurringRules: prev.recurringRules.map((rule) =>
            rule.id === id ? previous : rule,
          ),
        }));
        showToast(
          err instanceof Error ? err.message : 'No se pudo actualizar el automático',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const deleteRecurringRule = useCallback(
    async (id: string) => {
      const r = requireRepo();
      const previous = datasetRef.current.recurringRules.find((rule) => rule.id === id);
      if (!previous) return;

      setDataset((prev) => ({
        ...prev,
        recurringRules: prev.recurringRules.filter((rule) => rule.id !== id),
      }));
      showToast('Automático eliminado');

      try {
        await r.deleteRecurringRule(id);
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          recurringRules: [...prev.recurringRules, previous],
        }));
        showToast(
          err instanceof Error ? err.message : 'No se pudo eliminar el automático',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const runRecurringRuleNow = useCallback(
    async (rule: RecurringRule) => {
      const today = todayIso();
      const amountCop =
        rule.currency === 'USD' && rule.exchangeRate
          ? roundMoney(rule.amount * rule.exchangeRate, 'COP')
          : rule.currency === 'COP'
            ? roundMoney(rule.amount, 'COP')
            : roundMoney(rule.amountCop || 0, 'COP');

      await createTransaction({
        type: rule.type,
        accountId: rule.accountId,
        destinationAccountId: rule.destinationAccountId,
        categoryId: rule.categoryId,
        subcategoryId: rule.subcategoryId,
        description: rule.description,
        date: today,
        currency: rule.currency,
        amount: rule.amount,
        exchangeRate: rule.exchangeRate,
        originalUsdAmount: null,
        amountCop,
        destinationAmount: rule.destinationAmount,
        recurringRuleId: rule.id,
        scheduledDate: null,
        isAutomatic: true,
      });
    },
    [createTransaction],
  );

  const createDebt = useCallback(
    async (input: DebtInput) => {
      const r = requireRepo();
      const optimistic: Debt = {
        ...input,
        id: tempId(),
        createdAt: new Date().toISOString(),
      };
      setDataset((prev) => ({
        ...prev,
        debts: sortDebts([optimistic, ...prev.debts]),
      }));
      showToast('Deuda guardada', 'success');

      try {
        const created = await r.createDebt(input);
        setDataset((prev) => ({
          ...prev,
          debts: sortDebts(
            prev.debts.map((d) => (d.id === optimistic.id ? created : d)),
          ),
        }));
        return created;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          debts: prev.debts.filter((d) => d.id !== optimistic.id),
        }));
        showToast(
          err instanceof Error ? err.message : 'No se pudo guardar la deuda',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const updateDebt = useCallback(
    async (id: string, patch: Partial<DebtInput>, toastMessage?: string) => {
      const r = requireRepo();
      const previous = datasetRef.current.debts.find((d) => d.id === id);
      if (!previous) throw new Error('Deuda no encontrada');

      setDataset((prev) => ({
        ...prev,
        debts: sortDebts(
          prev.debts.map((d) => (d.id === id ? { ...d, ...patch } : d)),
        ),
      }));
      showToast(
        toastMessage ??
          (patch.settled === true
            ? 'Marcada como saldada'
            : patch.settled === false
              ? 'Marcada como pendiente'
              : 'Deuda actualizada'),
        'success',
      );

      try {
        const updated = await r.updateDebt(id, patch);
        setDataset((prev) => ({
          ...prev,
          debts: sortDebts(prev.debts.map((d) => (d.id === id ? updated : d))),
        }));
        return updated;
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          debts: sortDebts(prev.debts.map((d) => (d.id === id ? previous : d))),
        }));
        showToast(
          err instanceof Error ? err.message : 'No se pudo actualizar la deuda',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const deleteDebt = useCallback(
    async (id: string) => {
      const r = requireRepo();
      const previous = datasetRef.current.debts.find((d) => d.id === id);
      if (!previous) return;

      setDataset((prev) => ({
        ...prev,
        debts: prev.debts.filter((d) => d.id !== id),
      }));
      showToast('Deuda eliminada');

      try {
        await r.deleteDebt(id);
      } catch (err) {
        setDataset((prev) => ({
          ...prev,
          debts: sortDebts([previous, ...prev.debts]),
        }));
        showToast(
          err instanceof Error ? err.message : 'No se pudo eliminar la deuda',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const restoreBackup = useCallback(
    async (
      backup: FinanceDataset,
      successMessage = 'Respaldo restaurado correctamente',
    ) => {
      const r = requireRepo();
      const previous = datasetRef.current;
      setDataset(backup);
      try {
        const restored = await r.restoreBackup(backup);
        setDataset(restored);
        showToast(successMessage, 'success');
      } catch (err) {
        setDataset(previous);
        showToast(
          err instanceof Error ? err.message : 'No se pudo aplicar el cambio',
          'error',
        );
        throw err;
      }
    },
    [requireRepo, showToast],
  );

  const balances = useMemo(
    () => computeAllBalances(dataset.accounts, dataset.transactions),
    [dataset.accounts, dataset.transactions],
  );

  const portfolio = useMemo(
    () => computePortfolioSummary(dataset.accounts, balances),
    [dataset.accounts, balances],
  );

  const value: FinanceContextValue = {
    isSupabaseReady: isSupabaseConfigured,
    authLoading,
    dataLoading,
    user,
    signIn,
    signOut,
    dataset,
    balances,
    portfolio,
    error,
    reload,
    updateSettings,
    createAccount,
    updateAccount,
    createCategory,
    updateCategory,
    createSubcategory,
    updateSubcategory,
    createTransaction,
    updateTransaction,
    deleteTransaction,
    createRecurringRule,
    updateRecurringRule,
    deleteRecurringRule,
    runRecurringRuleNow,
    createDebt,
    updateDebt,
    deleteDebt,
    restoreBackup,
  };

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
};

export function useFinance(): FinanceContextValue {
  const ctx = useContext(FinanceContext);
  if (!ctx) throw new Error('useFinance debe usarse dentro de FinanceProvider');
  return ctx;
}
