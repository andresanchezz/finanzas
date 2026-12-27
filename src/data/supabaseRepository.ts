import type { SupabaseClient } from '@supabase/supabase-js';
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
  Transaction,
  TransactionInput,
  UserSettings,
} from '../types/finance';
import { DEFAULT_CATEGORY_SEEDS, DEFAULT_USD_RATE } from './defaults';
import type { FinanceRepository } from './repository';

type Row = Record<string, unknown>;

const toNum = (v: unknown, fallback = 0): number => {
  if (v === null || v === undefined || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

const toNullableNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function mapAccount(r: Row): Account {
  return {
    id: String(r.id),
    name: String(r.name),
    type: r.type as Account['type'],
    currency: r.currency as Account['currency'],
    color: String(r.color),
    initialBalance: toNum(r.initial_balance),
    initialExchangeRate: toNullableNum(r.initial_exchange_rate),
    sortOrder: toNum(r.sort_order),
    archived: Boolean(r.archived),
    createdAt: String(r.created_at),
  };
}

function mapCategory(r: Row): Category {
  return {
    id: String(r.id),
    name: String(r.name),
    type: r.type as Category['type'],
    color: String(r.color),
    sortOrder: toNum(r.sort_order),
    archived: Boolean(r.archived),
    createdAt: String(r.created_at),
  };
}

function mapSubcategory(r: Row): Subcategory {
  return {
    id: String(r.id),
    categoryId: String(r.category_id),
    name: String(r.name),
    archived: Boolean(r.archived),
    createdAt: String(r.created_at),
  };
}

function mapRecurringRule(r: Row): RecurringRule {
  return {
    id: String(r.id),
    type: r.type as RecurringRule['type'],
    accountId: String(r.account_id),
    destinationAccountId: r.destination_account_id ? String(r.destination_account_id) : null,
    categoryId: r.category_id ? String(r.category_id) : null,
    subcategoryId: r.subcategory_id ? String(r.subcategory_id) : null,
    description: String(r.description),
    currency: r.currency as RecurringRule['currency'],
    amount: toNum(r.amount),
    exchangeRate: toNullableNum(r.exchange_rate),
    originalUsdAmount: toNullableNum(r.original_usd_amount),
    amountCop: toNum(r.amount_cop),
    destinationAmount: toNullableNum(r.destination_amount),
    frequency: r.frequency as RecurringRule['frequency'],
    dayOfMonth: toNullableNum(r.day_of_month),
    dayOfWeek: toNullableNum(r.day_of_week),
    nextRunDate: String(r.next_run_date),
    active: Boolean(r.active),
    createdAt: String(r.created_at),
  };
}

function mapTransaction(r: Row): Transaction {
  return {
    id: String(r.id),
    type: r.type as Transaction['type'],
    accountId: String(r.account_id),
    destinationAccountId: r.destination_account_id ? String(r.destination_account_id) : null,
    categoryId: r.category_id ? String(r.category_id) : null,
    subcategoryId: r.subcategory_id ? String(r.subcategory_id) : null,
    description: String(r.description ?? ''),
    date: String(r.date),
    currency: r.currency as Transaction['currency'],
    amount: toNum(r.amount),
    exchangeRate: toNullableNum(r.exchange_rate),
    originalUsdAmount: toNullableNum(r.original_usd_amount),
    amountCop: toNum(r.amount_cop),
    destinationAmount: toNullableNum(r.destination_amount),
    recurringRuleId: r.recurring_rule_id ? String(r.recurring_rule_id) : null,
    scheduledDate: r.scheduled_date ? String(r.scheduled_date) : null,
    isAutomatic: Boolean(r.is_automatic),
    createdAt: String(r.created_at),
  };
}

function mapDebt(r: Row): Debt {
  const rawHistory = Array.isArray(r.payment_history) ? r.payment_history : [];
  const paymentHistory = rawHistory
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: String(item.id ?? ''),
      amount: toNum(item.amount),
      date: String(item.date ?? ''),
      note: String(item.note ?? ''),
      createdAt: String(item.createdAt ?? ''),
      linkedTransactionId: item.linkedTransactionId ? String(item.linkedTransactionId) : null,
      linkedAccountId: item.linkedAccountId ? String(item.linkedAccountId) : null,
      linkedAccountName: item.linkedAccountName ? String(item.linkedAccountName) : null,
    }))
    .filter((p) => p.amount > 0);

  return {
    id: String(r.id),
    direction: r.direction as Debt['direction'],
    person: String(r.person),
    note: String(r.note ?? ''),
    currency: r.currency as Debt['currency'],
    amount: toNum(r.amount),
    paidAmount: toNum(r.paid_amount, 0),
    paymentHistory,
    date: String(r.date),
    settled: Boolean(r.settled),
    settledAt: r.settled_at ? String(r.settled_at) : null,
    createdAt: String(r.created_at),
  };
}

function txInputToRow(userId: string, input: TransactionInput) {
  return {
    user_id: userId,
    type: input.type,
    account_id: input.accountId,
    destination_account_id: input.destinationAccountId,
    category_id: input.categoryId,
    subcategory_id: input.subcategoryId,
    description: input.description,
    date: input.date,
    currency: input.currency,
    amount: input.amount,
    exchange_rate: input.exchangeRate,
    original_usd_amount: input.originalUsdAmount,
    amount_cop: input.amountCop,
    destination_amount: input.destinationAmount,
    recurring_rule_id: input.recurringRuleId,
    scheduled_date: input.scheduledDate,
    is_automatic: input.isAutomatic,
  };
}

function ruleInputToRow(userId: string, input: RecurringRuleInput) {
  return {
    user_id: userId,
    type: input.type,
    account_id: input.accountId,
    destination_account_id: input.destinationAccountId,
    category_id: input.categoryId,
    subcategory_id: input.subcategoryId,
    description: input.description,
    currency: input.currency,
    amount: input.amount,
    exchange_rate: input.exchangeRate,
    original_usd_amount: input.originalUsdAmount,
    amount_cop: input.amountCop,
    destination_amount: input.destinationAmount,
    frequency: input.frequency,
    day_of_month: input.dayOfMonth,
    day_of_week: input.dayOfWeek,
    next_run_date: input.nextRunDate,
    active: input.active,
  };
}

export class SupabaseFinanceRepository implements FinanceRepository {
  private readonly client: SupabaseClient;
  private readonly userId: string;

  constructor(client: SupabaseClient, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  async loadAll(): Promise<FinanceDataset> {
    const [settingsRes, accRes, catRes, subRes, ruleRes, txRes, debtRes] =
      await Promise.all([
        this.client
          .from('user_settings')
          .select('*')
          .eq('user_id', this.userId)
          .maybeSingle(),
        this.client
          .from('accounts')
          .select('*')
          .eq('user_id', this.userId)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        this.client
          .from('categories')
          .select('*')
          .eq('user_id', this.userId)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        this.client
          .from('subcategories')
          .select('*')
          .eq('user_id', this.userId)
          .order('created_at', { ascending: true }),
        this.client
          .from('recurring_rules')
          .select('*')
          .eq('user_id', this.userId)
          .order('created_at', { ascending: true }),
        this.client
          .from('transactions')
          .select('*')
          .eq('user_id', this.userId)
          .order('date', { ascending: false })
          .order('created_at', { ascending: false }),
        this.client
          .from('debts')
          .select('*')
          .eq('user_id', this.userId)
          .order('settled', { ascending: true })
          .order('date', { ascending: false })
          .order('created_at', { ascending: false }),
      ]);

    for (const res of [settingsRes, accRes, catRes, subRes, ruleRes, txRes, debtRes]) {
      if (res.error) throw new Error(res.error.message);
    }

    const settingsRow = settingsRes.data as Row | null;
    const settings: UserSettings = settingsRow
      ? {
          defaultUsdRate: toNum(settingsRow.default_usd_rate, DEFAULT_USD_RATE),
          theme: (settingsRow.theme as UserSettings['theme']) ?? 'system',
        }
      : {
          defaultUsdRate: DEFAULT_USD_RATE,
          theme: 'system',
        };

    return {
      settings,
      accounts: ((accRes.data ?? []) as Row[]).map(mapAccount),
      categories: ((catRes.data ?? []) as Row[]).map(mapCategory),
      subcategories: ((subRes.data ?? []) as Row[]).map(mapSubcategory),
      recurringRules: ((ruleRes.data ?? []) as Row[]).map(mapRecurringRule),
      transactions: ((txRes.data ?? []) as Row[]).map(mapTransaction),
      debts: ((debtRes.data ?? []) as Row[]).map(mapDebt),
    };
  }

  async seedDefaultCategoriesIfEmpty(dataset: FinanceDataset): Promise<FinanceDataset> {
    if (dataset.categories.length > 0) return dataset;

    const categoryRows = DEFAULT_CATEGORY_SEEDS.map((seed, idx) => ({
      user_id: this.userId,
      name: seed.name,
      type: seed.type,
      color: seed.color,
      sort_order: idx,
      archived: false,
    }));

    const { data: createdCats, error: catErr } = await this.client
      .from('categories')
      .insert(categoryRows)
      .select('*');
    if (catErr) throw new Error(catErr.message);

    const mappedCats = ((createdCats ?? []) as Row[]).map(mapCategory);
    const catByKey = new Map(mappedCats.map((c) => [`${c.type}::${c.name}`, c]));

    const subRows: Array<{
      user_id: string;
      category_id: string;
      name: string;
      archived: boolean;
    }> = [];

    for (const seed of DEFAULT_CATEGORY_SEEDS) {
      const cat = catByKey.get(`${seed.type}::${seed.name}`);
      if (!cat) continue;
      for (const subName of seed.subcategories) {
        subRows.push({
          user_id: this.userId,
          category_id: cat.id,
          name: subName,
          archived: false,
        });
      }
    }

    let mappedSubs: Subcategory[] = [];
    if (subRows.length > 0) {
      const { data: createdSubs, error: subErr } = await this.client
        .from('subcategories')
        .insert(subRows)
        .select('*');
      if (subErr) throw new Error(subErr.message);
      mappedSubs = ((createdSubs ?? []) as Row[]).map(mapSubcategory);
    }

    await this.saveSettings(dataset.settings);

    return {
      ...dataset,
      categories: mappedCats,
      subcategories: mappedSubs,
    };
  }

  async saveSettings(settings: UserSettings): Promise<UserSettings> {
    const { error } = await this.client.from('user_settings').upsert(
      {
        user_id: this.userId,
        default_usd_rate: settings.defaultUsdRate,
        theme: settings.theme,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );
    if (error) throw new Error(error.message);
    return settings;
  }

  async createAccount(input: AccountInput): Promise<Account> {
    const { data, error } = await this.client
      .from('accounts')
      .insert({
        user_id: this.userId,
        name: input.name,
        type: input.type,
        currency: input.currency,
        color: input.color,
        initial_balance: input.initialBalance,
        initial_exchange_rate: input.initialExchangeRate,
        sort_order: input.sortOrder,
        archived: input.archived,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapAccount(data as Row);
  }

  async updateAccount(id: string, patch: Partial<AccountInput>): Promise<Account> {
    const row: Record<string, unknown> = {};
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.type !== undefined) row.type = patch.type;
    if (patch.currency !== undefined) row.currency = patch.currency;
    if (patch.color !== undefined) row.color = patch.color;
    if (patch.initialBalance !== undefined) row.initial_balance = patch.initialBalance;
    if (patch.initialExchangeRate !== undefined)
      row.initial_exchange_rate = patch.initialExchangeRate;
    if (patch.sortOrder !== undefined) row.sort_order = patch.sortOrder;
    if (patch.archived !== undefined) row.archived = patch.archived;

    const { data, error } = await this.client
      .from('accounts')
      .update(row)
      .eq('id', id)
      .eq('user_id', this.userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapAccount(data as Row);
  }

  async createCategory(input: CategoryInput): Promise<Category> {
    const { data, error } = await this.client
      .from('categories')
      .insert({
        user_id: this.userId,
        name: input.name,
        type: input.type,
        color: input.color,
        sort_order: input.sortOrder,
        archived: input.archived,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapCategory(data as Row);
  }

  async updateCategory(id: string, patch: Partial<CategoryInput>): Promise<Category> {
    const row: Record<string, unknown> = {};
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.type !== undefined) row.type = patch.type;
    if (patch.color !== undefined) row.color = patch.color;
    if (patch.sortOrder !== undefined) row.sort_order = patch.sortOrder;
    if (patch.archived !== undefined) row.archived = patch.archived;

    const { data, error } = await this.client
      .from('categories')
      .update(row)
      .eq('id', id)
      .eq('user_id', this.userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapCategory(data as Row);
  }

  async createSubcategory(input: SubcategoryInput): Promise<Subcategory> {
    const { data, error } = await this.client
      .from('subcategories')
      .insert({
        user_id: this.userId,
        category_id: input.categoryId,
        name: input.name,
        archived: input.archived,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapSubcategory(data as Row);
  }

  async updateSubcategory(
    id: string,
    patch: Partial<SubcategoryInput>,
  ): Promise<Subcategory> {
    const row: Record<string, unknown> = {};
    if (patch.name !== undefined) row.name = patch.name;
    if (patch.categoryId !== undefined) row.category_id = patch.categoryId;
    if (patch.archived !== undefined) row.archived = patch.archived;

    const { data, error } = await this.client
      .from('subcategories')
      .update(row)
      .eq('id', id)
      .eq('user_id', this.userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapSubcategory(data as Row);
  }

  async createTransaction(input: TransactionInput): Promise<Transaction> {
    const { data, error } = await this.client
      .from('transactions')
      .insert(txInputToRow(this.userId, input))
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapTransaction(data as Row);
  }

  async updateTransaction(
    id: string,
    patch: Partial<TransactionInput>,
  ): Promise<Transaction> {
    const row: Record<string, unknown> = {};
    if (patch.type !== undefined) row.type = patch.type;
    if (patch.accountId !== undefined) row.account_id = patch.accountId;
    if (patch.destinationAccountId !== undefined)
      row.destination_account_id = patch.destinationAccountId;
    if (patch.categoryId !== undefined) row.category_id = patch.categoryId;
    if (patch.subcategoryId !== undefined) row.subcategory_id = patch.subcategoryId;
    if (patch.description !== undefined) row.description = patch.description;
    if (patch.date !== undefined) row.date = patch.date;
    if (patch.currency !== undefined) row.currency = patch.currency;
    if (patch.amount !== undefined) row.amount = patch.amount;
    if (patch.exchangeRate !== undefined) row.exchange_rate = patch.exchangeRate;
    if (patch.originalUsdAmount !== undefined)
      row.original_usd_amount = patch.originalUsdAmount;
    if (patch.amountCop !== undefined) row.amount_cop = patch.amountCop;
    if (patch.destinationAmount !== undefined)
      row.destination_amount = patch.destinationAmount;
    if (patch.recurringRuleId !== undefined)
      row.recurring_rule_id = patch.recurringRuleId;
    if (patch.scheduledDate !== undefined) row.scheduled_date = patch.scheduledDate;
    if (patch.isAutomatic !== undefined) row.is_automatic = patch.isAutomatic;

    const { data, error } = await this.client
      .from('transactions')
      .update(row)
      .eq('id', id)
      .eq('user_id', this.userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapTransaction(data as Row);
  }

  async deleteTransaction(id: string): Promise<void> {
    const { error } = await this.client
      .from('transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', this.userId);
    if (error) throw new Error(error.message);
  }

  async createRecurringRule(input: RecurringRuleInput): Promise<RecurringRule> {
    const { data, error } = await this.client
      .from('recurring_rules')
      .insert(ruleInputToRow(this.userId, input))
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapRecurringRule(data as Row);
  }

  async updateRecurringRule(
    id: string,
    patch: Partial<RecurringRuleInput>,
  ): Promise<RecurringRule> {
    const row: Record<string, unknown> = {};
    if (patch.type !== undefined) row.type = patch.type;
    if (patch.accountId !== undefined) row.account_id = patch.accountId;
    if (patch.destinationAccountId !== undefined)
      row.destination_account_id = patch.destinationAccountId;
    if (patch.categoryId !== undefined) row.category_id = patch.categoryId;
    if (patch.subcategoryId !== undefined) row.subcategory_id = patch.subcategoryId;
    if (patch.description !== undefined) row.description = patch.description;
    if (patch.currency !== undefined) row.currency = patch.currency;
    if (patch.amount !== undefined) row.amount = patch.amount;
    if (patch.exchangeRate !== undefined) row.exchange_rate = patch.exchangeRate;
    if (patch.originalUsdAmount !== undefined)
      row.original_usd_amount = patch.originalUsdAmount;
    if (patch.amountCop !== undefined) row.amount_cop = patch.amountCop;
    if (patch.destinationAmount !== undefined)
      row.destination_amount = patch.destinationAmount;
    if (patch.frequency !== undefined) row.frequency = patch.frequency;
    if (patch.dayOfMonth !== undefined) row.day_of_month = patch.dayOfMonth;
    if (patch.dayOfWeek !== undefined) row.day_of_week = patch.dayOfWeek;
    if (patch.nextRunDate !== undefined) row.next_run_date = patch.nextRunDate;
    if (patch.active !== undefined) row.active = patch.active;

    const { data, error } = await this.client
      .from('recurring_rules')
      .update(row)
      .eq('id', id)
      .eq('user_id', this.userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapRecurringRule(data as Row);
  }

  async deleteRecurringRule(id: string): Promise<void> {
    const { error } = await this.client
      .from('recurring_rules')
      .delete()
      .eq('id', id)
      .eq('user_id', this.userId);
    if (error) throw new Error(error.message);
  }

  async createDebt(input: DebtInput): Promise<Debt> {
    const { data, error } = await this.client
      .from('debts')
      .insert({
        user_id: this.userId,
        direction: input.direction,
        person: input.person,
        note: input.note,
        currency: input.currency,
        amount: input.amount,
        paid_amount: input.paidAmount,
        payment_history: input.paymentHistory,
        date: input.date,
        settled: input.settled,
        settled_at: input.settledAt,
      })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapDebt(data as Row);
  }

  async updateDebt(id: string, patch: Partial<DebtInput>): Promise<Debt> {
    const row: Record<string, unknown> = {};
    if (patch.direction !== undefined) row.direction = patch.direction;
    if (patch.person !== undefined) row.person = patch.person;
    if (patch.note !== undefined) row.note = patch.note;
    if (patch.currency !== undefined) row.currency = patch.currency;
    if (patch.amount !== undefined) row.amount = patch.amount;
    if (patch.paidAmount !== undefined) row.paid_amount = patch.paidAmount;
    if (patch.paymentHistory !== undefined) row.payment_history = patch.paymentHistory;
    if (patch.date !== undefined) row.date = patch.date;
    if (patch.settled !== undefined) row.settled = patch.settled;
    if (patch.settledAt !== undefined) row.settled_at = patch.settledAt;

    const { data, error } = await this.client
      .from('debts')
      .update(row)
      .eq('id', id)
      .eq('user_id', this.userId)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    return mapDebt(data as Row);
  }

  async deleteDebt(id: string): Promise<void> {
    const { error } = await this.client
      .from('debts')
      .delete()
      .eq('id', id)
      .eq('user_id', this.userId);
    if (error) throw new Error(error.message);
  }

  async applyDueRecurring(
    transactionsToCreate: TransactionInput[],
    ruleUpdates: Array<{ id: string; nextRunDate: string }>,
  ): Promise<{ created: Transaction[]; updatedRules: RecurringRule[] }> {
    const created: Transaction[] = [];

    for (const txInput of transactionsToCreate) {
      const { data, error } = await this.client
        .from('transactions')
        .insert(txInputToRow(this.userId, txInput))
        .select('*')
        .single();
      if (error) {
        // Ignore unique violation from concurrent execution on another device
        if (error.code === '23505') continue;
        throw new Error(error.message);
      }
      if (data) created.push(mapTransaction(data as Row));
    }

    const updatedRules: RecurringRule[] = [];
    for (const upd of ruleUpdates) {
      const updated = await this.updateRecurringRule(upd.id, {
        nextRunDate: upd.nextRunDate,
      });
      updatedRules.push(updated);
    }

    return { created, updatedRules };
  }

  async restoreBackup(dataset: FinanceDataset): Promise<FinanceDataset> {
    // Delete in FK-safe order for current user
    for (const table of [
      'debts',
      'transactions',
      'recurring_rules',
      'subcategories',
      'categories',
      'accounts',
    ] as const) {
      const { error } = await this.client.from(table).delete().eq('user_id', this.userId);
      if (error) throw new Error(error.message);
    }

    await this.saveSettings(dataset.settings);

    if (dataset.accounts.length > 0) {
      const { error } = await this.client.from('accounts').insert(
        dataset.accounts.map((a) => ({
          id: a.id,
          user_id: this.userId,
          name: a.name,
          type: a.type,
          currency: a.currency,
          color: a.color,
          initial_balance: a.initialBalance,
          initial_exchange_rate: a.initialExchangeRate ?? null,
          sort_order: a.sortOrder,
          archived: a.archived,
          created_at: a.createdAt,
        })),
      );
      if (error) throw new Error(error.message);
    }

    if (dataset.categories.length > 0) {
      const { error } = await this.client.from('categories').insert(
        dataset.categories.map((c) => ({
          id: c.id,
          user_id: this.userId,
          name: c.name,
          type: c.type,
          color: c.color,
          sort_order: c.sortOrder,
          archived: c.archived,
          created_at: c.createdAt,
        })),
      );
      if (error) throw new Error(error.message);
    }

    if (dataset.subcategories.length > 0) {
      const { error } = await this.client.from('subcategories').insert(
        dataset.subcategories.map((s) => ({
          id: s.id,
          user_id: this.userId,
          category_id: s.categoryId,
          name: s.name,
          archived: s.archived,
          created_at: s.createdAt,
        })),
      );
      if (error) throw new Error(error.message);
    }

    if (dataset.recurringRules.length > 0) {
      const { error } = await this.client.from('recurring_rules').insert(
        dataset.recurringRules.map((r) => ({
          id: r.id,
          ...ruleInputToRow(this.userId, r),
          created_at: r.createdAt,
        })),
      );
      if (error) throw new Error(error.message);
    }

    if (dataset.transactions.length > 0) {
      const { error } = await this.client.from('transactions').insert(
        dataset.transactions.map((t) => ({
          id: t.id,
          ...txInputToRow(this.userId, t),
          created_at: t.createdAt,
        })),
      );
      if (error) throw new Error(error.message);
    }

    if (dataset.debts && dataset.debts.length > 0) {
      const { error } = await this.client.from('debts').insert(
        dataset.debts.map((d) => ({
          id: d.id,
          user_id: this.userId,
          direction: d.direction,
          person: d.person,
          note: d.note,
          currency: d.currency,
          amount: d.amount,
          paid_amount: d.paidAmount ?? 0,
          payment_history: d.paymentHistory ?? [],
          date: d.date,
          settled: d.settled,
          settled_at: d.settledAt,
          created_at: d.createdAt,
        })),
      );
      if (error) throw new Error(error.message);
    }

    return this.loadAll();
  }
}
