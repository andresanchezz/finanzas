import type {
  Account,
  AccountInput,
  Category,
  CategoryInput,
  FinanceDataset,
  RecurringRule,
  RecurringRuleInput,
  Subcategory,
  SubcategoryInput,
  Transaction,
  TransactionInput,
  UserSettings,
} from '../types/finance';
import { DEFAULT_CATEGORY_SEEDS, DEFAULT_USD_RATE } from './defaults';
import type { FinanceRepository } from './repository';

const STORAGE_KEY = 'cuentas_finanzas_local_v1';

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function emptyDataset(): FinanceDataset {
  return {
    settings: {
      defaultUsdRate: DEFAULT_USD_RATE,
      theme: 'system',
    },
    accounts: [],
    categories: [],
    subcategories: [],
    recurringRules: [],
    transactions: [],
  };
}

function readStorage(): FinanceDataset {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyDataset();
    const parsed = JSON.parse(raw) as Partial<FinanceDataset>;
    return {
      settings: {
        defaultUsdRate: Number(parsed.settings?.defaultUsdRate) || DEFAULT_USD_RATE,
        theme: parsed.settings?.theme ?? 'system',
      },
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
      subcategories: Array.isArray(parsed.subcategories) ? parsed.subcategories : [],
      recurringRules: Array.isArray(parsed.recurringRules) ? parsed.recurringRules : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    };
  } catch {
    return emptyDataset();
  }
}

function writeStorage(dataset: FinanceDataset): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(dataset));
}

/**
 * LocalStorage-backed repository used only when Supabase env variables
 * are not configured yet (allows testing and exporting JSON to Supabase later).
 */
export class LocalFinanceRepository implements FinanceRepository {
  readonly mode = 'local' as const;

  async loadAll(): Promise<FinanceDataset> {
    return readStorage();
  }

  async seedDefaultCategoriesIfEmpty(dataset: FinanceDataset): Promise<FinanceDataset> {
    if (dataset.categories.length > 0) return dataset;
    const now = new Date().toISOString();
    const categories: Category[] = [];
    const subcategories: Subcategory[] = [];

    DEFAULT_CATEGORY_SEEDS.forEach((seed, idx) => {
      const catId = newUuid();
      categories.push({
        id: catId,
        name: seed.name,
        type: seed.type,
        color: seed.color,
        sortOrder: idx,
        archived: false,
        createdAt: now,
      });
      seed.subcategories.forEach((subName) => {
        subcategories.push({
          id: newUuid(),
          categoryId: catId,
          name: subName,
          archived: false,
          createdAt: now,
        });
      });
    });

    const next: FinanceDataset = {
      ...dataset,
      categories,
      subcategories,
    };
    writeStorage(next);
    return next;
  }

  async saveSettings(settings: UserSettings): Promise<UserSettings> {
    const db = readStorage();
    db.settings = settings;
    writeStorage(db);
    return settings;
  }

  async createAccount(input: AccountInput): Promise<Account> {
    const db = readStorage();
    const created: Account = {
      ...input,
      id: newUuid(),
      createdAt: new Date().toISOString(),
    };
    db.accounts.push(created);
    writeStorage(db);
    return created;
  }

  async updateAccount(id: string, patch: Partial<AccountInput>): Promise<Account> {
    const db = readStorage();
    const idx = db.accounts.findIndex((a) => a.id === id);
    if (idx === -1) throw new Error('Cuenta no encontrada');
    db.accounts[idx] = { ...db.accounts[idx], ...patch };
    writeStorage(db);
    return db.accounts[idx];
  }

  async createCategory(input: CategoryInput): Promise<Category> {
    const db = readStorage();
    const created: Category = {
      ...input,
      id: newUuid(),
      createdAt: new Date().toISOString(),
    };
    db.categories.push(created);
    writeStorage(db);
    return created;
  }

  async updateCategory(id: string, patch: Partial<CategoryInput>): Promise<Category> {
    const db = readStorage();
    const idx = db.categories.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Categoría no encontrada');
    db.categories[idx] = { ...db.categories[idx], ...patch };
    writeStorage(db);
    return db.categories[idx];
  }

  async createSubcategory(input: SubcategoryInput): Promise<Subcategory> {
    const db = readStorage();
    const created: Subcategory = {
      ...input,
      id: newUuid(),
      createdAt: new Date().toISOString(),
    };
    db.subcategories.push(created);
    writeStorage(db);
    return created;
  }

  async updateSubcategory(
    id: string,
    patch: Partial<SubcategoryInput>,
  ): Promise<Subcategory> {
    const db = readStorage();
    const idx = db.subcategories.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error('Subcategoría no encontrada');
    db.subcategories[idx] = { ...db.subcategories[idx], ...patch };
    writeStorage(db);
    return db.subcategories[idx];
  }

  async createTransaction(input: TransactionInput): Promise<Transaction> {
    const db = readStorage();
    const created: Transaction = {
      ...input,
      id: newUuid(),
      createdAt: new Date().toISOString(),
    };
    db.transactions.unshift(created);
    writeStorage(db);
    return created;
  }

  async updateTransaction(
    id: string,
    patch: Partial<TransactionInput>,
  ): Promise<Transaction> {
    const db = readStorage();
    const idx = db.transactions.findIndex((t) => t.id === id);
    if (idx === -1) throw new Error('Movimiento no encontrado');
    db.transactions[idx] = { ...db.transactions[idx], ...patch };
    writeStorage(db);
    return db.transactions[idx];
  }

  async deleteTransaction(id: string): Promise<void> {
    const db = readStorage();
    db.transactions = db.transactions.filter((t) => t.id !== id);
    writeStorage(db);
  }

  async createRecurringRule(input: RecurringRuleInput): Promise<RecurringRule> {
    const db = readStorage();
    const created: RecurringRule = {
      ...input,
      id: newUuid(),
      createdAt: new Date().toISOString(),
    };
    db.recurringRules.push(created);
    writeStorage(db);
    return created;
  }

  async updateRecurringRule(
    id: string,
    patch: Partial<RecurringRuleInput>,
  ): Promise<RecurringRule> {
    const db = readStorage();
    const idx = db.recurringRules.findIndex((r) => r.id === id);
    if (idx === -1) throw new Error('Movimiento automático no encontrado');
    db.recurringRules[idx] = { ...db.recurringRules[idx], ...patch };
    writeStorage(db);
    return db.recurringRules[idx];
  }

  async deleteRecurringRule(id: string): Promise<void> {
    const db = readStorage();
    db.recurringRules = db.recurringRules.filter((r) => r.id !== id);
    writeStorage(db);
  }

  async applyDueRecurring(
    transactionsToCreate: TransactionInput[],
    ruleUpdates: Array<{ id: string; nextRunDate: string }>,
  ): Promise<{ created: Transaction[]; updatedRules: RecurringRule[] }> {
    const db = readStorage();
    const existingKeys = new Set(
      db.transactions
        .filter((t) => t.recurringRuleId && t.scheduledDate)
        .map((t) => `${t.recurringRuleId}::${t.scheduledDate}`),
    );

    const created: Transaction[] = [];
    for (const input of transactionsToCreate) {
      const key =
        input.recurringRuleId && input.scheduledDate
          ? `${input.recurringRuleId}::${input.scheduledDate}`
          : null;
      if (key && existingKeys.has(key)) continue;
      const tx: Transaction = {
        ...input,
        id: newUuid(),
        createdAt: new Date().toISOString(),
      };
      db.transactions.unshift(tx);
      created.push(tx);
      if (key) existingKeys.add(key);
    }

    const updatedRules: RecurringRule[] = [];
    for (const upd of ruleUpdates) {
      const idx = db.recurringRules.findIndex((r) => r.id === upd.id);
      if (idx !== -1) {
        db.recurringRules[idx] = {
          ...db.recurringRules[idx],
          nextRunDate: upd.nextRunDate,
        };
        updatedRules.push(db.recurringRules[idx]);
      }
    }

    writeStorage(db);
    return { created, updatedRules };
  }

  async restoreBackup(dataset: FinanceDataset): Promise<FinanceDataset> {
    writeStorage(dataset);
    return readStorage();
  }
}
