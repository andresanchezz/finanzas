export type Currency = 'COP' | 'USD';
export type AccountType = 'bank' | 'credit_card';
export type CategoryType = 'expense' | 'income';
export type TransactionType = 'expense' | 'income' | 'transfer';
export type DebtDirection = 'owed_to_me' | 'i_owe';
export type RecurrenceFrequency = 'weekly' | 'biweekly' | 'monthly';
export type ThemePreference = 'light' | 'dark' | 'system';
export type PeriodKind = 'week' | 'month' | 'year';

export interface UserSettings {
  defaultUsdRate: number;
  theme: ThemePreference;
}

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  color: string;
  initialBalance: number;
  /** Exchange rate (COP per 1 USD) entered when creating a USD account */
  initialExchangeRate: number | null;
  sortOrder: number;
  archived: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  color: string;
  sortOrder: number;
  archived: boolean;
  createdAt: string;
}

export interface Subcategory {
  id: string;
  categoryId: string;
  name: string;
  archived: boolean;
  createdAt: string;
}

export interface RecurringRule {
  id: string;
  type: TransactionType;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  description: string;
  /** Always matches source account currency */
  currency: Currency;
  /** Native amount in source account currency */
  amount: number;
  /** COP per 1 USD when USD is involved */
  exchangeRate: number | null;
  /** Original USD value when entered in USD on a COP account */
  originalUsdAmount: number | null;
  /** Normalized COP value */
  amountCop: number;
  /** Amount credited to destination account for transfers */
  destinationAmount: number | null;
  frequency: RecurrenceFrequency;
  dayOfMonth: number | null;
  dayOfWeek: number | null;
  /** YYYY-MM-DD */
  nextRunDate: string;
  active: boolean;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  accountId: string;
  destinationAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  description: string;
  /** YYYY-MM-DD */
  date: string;
  /** Always matches source account currency */
  currency: Currency;
  /** Native amount in source account currency */
  amount: number;
  /** COP per 1 USD when USD is involved */
  exchangeRate: number | null;
  /** Original USD value when user entered a USD purchase on a COP account */
  originalUsdAmount: number | null;
  /** Normalized COP value locked at transaction time */
  amountCop: number;
  /** Credited amount in destination account's native currency (transfers only) */
  destinationAmount: number | null;
  recurringRuleId: string | null;
  scheduledDate: string | null;
  isAutomatic: boolean;
  createdAt: string;
}

export interface DebtPayment {
  id: string;
  amount: number;
  date: string;
  note: string;
  createdAt: string;
  /** Set only when the user explicitly chose to also record this payment in a bank/card */
  linkedTransactionId?: string | null;
  linkedAccountId?: string | null;
  linkedAccountName?: string | null;
}

export interface Debt {
  id: string;
  direction: DebtDirection;
  person: string;
  note: string;
  currency: Currency;
  amount: number;
  paidAmount: number;
  paymentHistory: DebtPayment[];
  /** YYYY-MM-DD */
  date: string;
  settled: boolean;
  settledAt: string | null;
  createdAt: string;
}

export interface FinanceDataset {
  settings: UserSettings;
  accounts: Account[];
  categories: Category[];
  subcategories: Subcategory[];
  recurringRules: RecurringRule[];
  transactions: Transaction[];
  debts: Debt[];
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  data: FinanceDataset;
}

export type AccountInput = Omit<Account, 'id' | 'createdAt'>;
export type CategoryInput = Omit<Category, 'id' | 'createdAt'>;
export type SubcategoryInput = Omit<Subcategory, 'id' | 'createdAt'>;
export type RecurringRuleInput = Omit<RecurringRule, 'id' | 'createdAt'>;
export type TransactionInput = Omit<Transaction, 'id' | 'createdAt'>;
export type DebtInput = Omit<Debt, 'id' | 'createdAt'>;
