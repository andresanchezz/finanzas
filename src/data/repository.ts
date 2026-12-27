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

export interface FinanceRepository {
  loadAll(): Promise<FinanceDataset>;
  seedDefaultCategoriesIfEmpty(dataset: FinanceDataset): Promise<FinanceDataset>;
  saveSettings(settings: UserSettings): Promise<UserSettings>;

  createAccount(input: AccountInput): Promise<Account>;
  updateAccount(id: string, patch: Partial<AccountInput>): Promise<Account>;

  createCategory(input: CategoryInput): Promise<Category>;
  updateCategory(id: string, patch: Partial<CategoryInput>): Promise<Category>;

  createSubcategory(input: SubcategoryInput): Promise<Subcategory>;
  updateSubcategory(id: string, patch: Partial<SubcategoryInput>): Promise<Subcategory>;

  createTransaction(input: TransactionInput): Promise<Transaction>;
  updateTransaction(id: string, patch: Partial<TransactionInput>): Promise<Transaction>;
  deleteTransaction(id: string): Promise<void>;

  createRecurringRule(input: RecurringRuleInput): Promise<RecurringRule>;
  updateRecurringRule(
    id: string,
    patch: Partial<RecurringRuleInput>,
  ): Promise<RecurringRule>;
  deleteRecurringRule(id: string): Promise<void>;

  createDebt(input: DebtInput): Promise<Debt>;
  updateDebt(id: string, patch: Partial<DebtInput>): Promise<Debt>;
  deleteDebt(id: string): Promise<void>;

  applyDueRecurring(
    transactionsToCreate: TransactionInput[],
    ruleUpdates: Array<{ id: string; nextRunDate: string }>,
  ): Promise<{ created: Transaction[]; updatedRules: RecurringRule[] }>;

  restoreBackup(dataset: FinanceDataset): Promise<FinanceDataset>;
}
