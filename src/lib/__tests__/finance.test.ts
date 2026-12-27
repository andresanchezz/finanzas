import { describe, expect, it } from 'vitest';
import { buildBackupJson, buildReadableCsv, parseBackupJson } from '../export';
import {
  computeAllBalances,
  computeCustomRangeStats,
  computeDebtsSummary,
  computeGlobalPeriodStats,
  computePortfolioSummary,
  computeUsdStagedBasis,
} from '../finance';
import {
  formatInputInitial,
  formatMoney,
  formatTypingCop,
  formatTypingUsd,
  parseAmountInput,
} from '../format';
import { advanceRuleDate, collectDueAutomaticTransactions } from '../recurring';
import type {
  Account,
  Category,
  Debt,
  FinanceDataset,
  RecurringRule,
  Subcategory,
  Transaction,
} from '../../types/finance';

const makeAccount = (overrides: Partial<Account>): Account => ({
  id: 'acc-1',
  name: 'Bancolombia',
  type: 'bank',
  currency: 'COP',
  color: '#1F6F54',
  initialBalance: 0,
  initialExchangeRate: null,
  sortOrder: 0,
  archived: false,
  createdAt: '2026-01-01T00:00:00Z',
  ...overrides,
});

const makeTx = (overrides: Partial<Transaction>): Transaction => ({
  id: 'tx-1',
  type: 'expense',
  accountId: 'acc-1',
  destinationAccountId: null,
  categoryId: null,
  subcategoryId: null,
  description: '',
  date: '2026-12-10',
  currency: 'COP',
  amount: 0,
  exchangeRate: null,
  originalUsdAmount: null,
  amountCop: 0,
  destinationAmount: null,
  recurringRuleId: null,
  scheduledDate: null,
  isAutomatic: false,
  createdAt: '2026-12-10T10:00:00Z',
  ...overrides,
});

describe('finance math & strict currency separation', () => {
  it('computes COP banks, USD banks, credit card debt/overpayment, and COP->USD transfers accurately', () => {
    const bankCop = makeAccount({ id: 'b-cop', initialBalance: 2_000_000 });
    const bankUsd = makeAccount({
      id: 'b-usd',
      name: 'DollarApp',
      currency: 'USD',
      initialBalance: 100,
    });
    const card = makeAccount({
      id: 'cc-1',
      name: 'Visa',
      type: 'credit_card',
      initialBalance: 0,
    });

    const txs: Transaction[] = [
      // Expense on credit card
      makeTx({
        id: 't1',
        type: 'expense',
        accountId: 'cc-1',
        amount: 300_000,
        amountCop: 300_000,
      }),
      // Pay credit card from COP bank (transfer: does NOT double-count expense)
      makeTx({
        id: 't2',
        type: 'transfer',
        accountId: 'b-cop',
        destinationAccountId: 'cc-1',
        amount: 200_000,
        destinationAmount: 200_000,
        amountCop: 200_000,
      }),
      // Cross-currency transfer COP -> USD at rate 4200
      makeTx({
        id: 't3',
        type: 'transfer',
        accountId: 'b-cop',
        destinationAccountId: 'b-usd',
        currency: 'COP',
        amount: 420_000,
        destinationAmount: 100,
        exchangeRate: 4200,
        amountCop: 420_000,
      }),
      // Pure USD expense (no exchange rate involved)
      makeTx({
        id: 't4',
        type: 'expense',
        accountId: 'b-usd',
        currency: 'USD',
        amount: 25.5,
        exchangeRate: null,
        amountCop: 0,
      }),
    ];

    const accounts = [bankCop, bankUsd, card];
    const balances = computeAllBalances(accounts, txs);

    expect(balances.get('b-cop')).toBe(1_380_000);
    expect(balances.get('b-usd')).toBe(174.5);
    expect(balances.get('cc-1')).toBe(-100_000);

    const summary = computePortfolioSummary(accounts, balances);
    expect(summary.hasUsdAccounts).toBe(true);
    expect(summary.banksCop).toBe(1_380_000);
    expect(summary.banksUsd).toBe(174.5);
    expect(summary.creditCardsDebtCop).toBe(100_000);
    expect(summary.netWorthCop).toBe(1_280_000);
    expect(summary.netWorthUsd).toBe(174.5);

    // Overpaying credit card keeps banksCop + creditCardsCop === netWorthCop
    const overpaidTxs: Transaction[] = [
      ...txs,
      makeTx({
        id: 't5',
        type: 'transfer',
        accountId: 'b-cop',
        destinationAccountId: 'cc-1',
        amount: 250_000,
        destinationAmount: 250_000,
        amountCop: 250_000,
      }),
    ];
    const overpaidBalances = computeAllBalances(accounts, overpaidTxs);
    const overpaidSummary = computePortfolioSummary(accounts, overpaidBalances);
    expect(overpaidSummary.creditCardsCop).toBe(150_000);
    expect(overpaidSummary.banksCop + overpaidSummary.creditCardsCop).toBe(
      overpaidSummary.netWorthCop,
    );
  });

  it('averages staged USD deposits in COP accurately without mixing USD into COP spending', () => {
    const usdBank = makeAccount({
      id: 'b-usd',
      currency: 'USD',
      initialBalance: 100,
      initialExchangeRate: 4000,
    });
    const txs: Transaction[] = [
      // Second stage deposit at higher rate: 100 USD @ 4400
      makeTx({
        id: 'd1',
        type: 'income',
        accountId: 'b-usd',
        currency: 'USD',
        date: '2026-12-05',
        amount: 100,
        exchangeRate: 4400,
        amountCop: 440_000,
      }),
      // Spend 100 USD @ 4300 -> leaves 100 USD at weighted avg entry 4200
      makeTx({
        id: 'e1',
        type: 'expense',
        accountId: 'b-usd',
        currency: 'USD',
        date: '2026-12-10',
        amount: 100,
        exchangeRate: 4300,
        amountCop: 430_000,
      }),
    ];

    const basis = computeUsdStagedBasis(usdBank, txs);
    expect(basis.usdBalance).toBe(100);
    expect(basis.copBasis).toBe(420_000);
    expect(basis.weightedAvgRate).toBe(4200);

    // COP analytics completely ignores these USD movements
    const copStats = computeGlobalPeriodStats(txs, [], [], 'month', '2026-12-15', 'COP');
    expect(copStats.expense).toBe(0);
    expect(copStats.income).toBe(0);

    // USD analytics shows exact USD amounts
    const usdStats = computeGlobalPeriodStats(txs, [], [], 'month', '2026-12-15', 'USD');
    expect(usdStats.expense).toBe(100);
    expect(usdStats.income).toBe(100);
  });

  it('tracks free USD bonuses at $0 cost to lower effective rate and track real COP cost of USD spending', () => {
    const arq = makeAccount({
      id: 'arq',
      name: 'ARQ',
      currency: 'USD',
      initialBalance: 0,
      initialExchangeRate: null,
    });
    const txs: Transaction[] = [
      // Bought 1000 USD at 3150 -> 3.150.000 COP
      makeTx({
        id: 'buy1',
        type: 'income',
        accountId: 'arq',
        currency: 'USD',
        date: '2026-07-30',
        amount: 1000,
        exchangeRate: 3150,
        amountCop: 3_150_000,
      }),
      // Free 50 USD reward at $0 COP cost -> total 1050 USD, effective rate = 3.150.000 / 1050 = 3.000 COP/USD
      makeTx({
        id: 'rew1',
        type: 'income',
        accountId: 'arq',
        currency: 'USD',
        date: '2026-08-08',
        amount: 50,
        exchangeRate: 0,
        amountCop: 0,
      }),
      // Spend 100 USD (market rate 3386.60, but real cost basis = 100 * 3000 = 300.000 COP)
      makeTx({
        id: 'sp1',
        type: 'expense',
        accountId: 'arq',
        currency: 'USD',
        date: '2026-11-28',
        amount: 100,
        exchangeRate: 3386.6,
        amountCop: 338_660,
      }),
    ];

    const basis = computeUsdStagedBasis(arq, txs);
    expect(basis.usdBalance).toBe(950);
    expect(basis.purchasedUsd).toBe(1000);
    expect(basis.purchaseAvgRate).toBe(3150);
    expect(basis.freeUsd).toBe(50);
    expect(basis.weightedAvgRate).toBe(3000);
    expect(basis.copBasis).toBe(2_850_000);
    expect(basis.totalSpentUsd).toBe(100);
    expect(basis.totalSpentCostCop).toBe(300_000);
    expect(basis.totalSpentMarketCop).toBe(338_660);
  });

  it('keeps COP and USD period analytics 100% separate and excludes transfers', () => {
    const categories: Category[] = [
      {
        id: 'c-food',
        name: 'Comida',
        type: 'expense',
        color: '#C44536',
        sortOrder: 0,
        archived: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
      {
        id: 'c-sal',
        name: 'Sueldo',
        type: 'income',
        color: '#1F6F54',
        sortOrder: 1,
        archived: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
    const subs: Subcategory[] = [
      {
        id: 's-mkt',
        categoryId: 'c-food',
        name: 'Mercado',
        archived: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];

    const txs: Transaction[] = [
      makeTx({
        id: 'p1',
        type: 'expense',
        categoryId: 'c-food',
        date: '2026-11-12',
        currency: 'COP',
        amount: 200_000,
        amountCop: 200_000,
      }),
      makeTx({
        id: 'c1',
        type: 'expense',
        categoryId: 'c-food',
        subcategoryId: 's-mkt',
        date: '2026-12-05',
        currency: 'COP',
        amount: 250_000,
        amountCop: 250_000,
      }),
      makeTx({
        id: 'c2',
        type: 'income',
        categoryId: 'c-sal',
        date: '2026-12-15',
        currency: 'COP',
        amount: 3_000_000,
        amountCop: 3_000_000,
      }),
      // Pure USD expense must NOT pollute COP stats
      makeTx({
        id: 'u1',
        type: 'expense',
        accountId: 'b-usd',
        categoryId: 'c-food',
        date: '2026-12-08',
        currency: 'USD',
        amount: 40.25,
        amountCop: 0,
      }),
      // Transfer must NOT appear in income or expense
      makeTx({
        id: 'c3',
        type: 'transfer',
        destinationAccountId: 'cc-1',
        date: '2026-12-16',
        currency: 'COP',
        amount: 500_000,
        destinationAmount: 500_000,
        amountCop: 500_000,
      }),
    ];

    const copStats = computeGlobalPeriodStats(
      txs,
      categories,
      subs,
      'month',
      '2026-12-20',
      'COP',
    );
    expect(copStats.expense).toBe(250_000);
    expect(copStats.income).toBe(3_000_000);
    expect(copStats.expenseDeltaPct).toBe(25);
    expect(copStats.expenseByCategory).toHaveLength(1);
    expect(copStats.expenseByCategory[0].percentage).toBe(100);
    expect(copStats.expenseByCategory[0].subcategories[0].name).toBe('Mercado');

    const usdStats = computeGlobalPeriodStats(
      txs,
      categories,
      subs,
      'month',
      '2026-12-20',
      'USD',
    );
    expect(usdStats.expense).toBe(40.25);
    expect(usdStats.income).toBe(0);
    expect(usdStats.expenseByCategory[0].amount).toBe(40.25);
  });
});

describe('automatic recurring engine', () => {
  it('handles monthly Feb clamping and Colombian quincena dates', () => {
    expect(advanceRuleDate('2026-01-30', 'monthly', 30)).toBe('2026-02-28');
    expect(advanceRuleDate('2026-02-28', 'monthly', 30)).toBe('2026-03-30');
    expect(advanceRuleDate('2026-02-15', 'biweekly', 15)).toBe('2026-02-28');
    expect(advanceRuleDate('2026-02-28', 'biweekly', 15)).toBe('2026-03-15');
  });

  it('generates due transactions idempotently without duplicating existing runs', () => {
    const bank = makeAccount({ id: 'b1' });
    const rule: RecurringRule = {
      id: 'rule-salary',
      type: 'income',
      accountId: 'b1',
      destinationAccountId: null,
      categoryId: null,
      subcategoryId: null,
      description: 'Sueldo',
      currency: 'COP',
      amount: 4_500_000,
      exchangeRate: null,
      originalUsdAmount: null,
      amountCop: 4_500_000,
      destinationAmount: null,
      frequency: 'monthly',
      dayOfMonth: 15,
      dayOfWeek: null,
      nextRunDate: '2026-11-15',
      active: true,
      createdAt: '2026-10-01T00:00:00Z',
    };

    const existing: Transaction[] = [
      makeTx({
        id: 'already',
        type: 'income',
        accountId: 'b1',
        amount: 4_500_000,
        amountCop: 4_500_000,
        date: '2026-11-15',
        recurringRuleId: 'rule-salary',
        scheduledDate: '2026-11-15',
        isAutomatic: true,
      }),
    ];

    const plan = collectDueAutomaticTransactions(
      [rule],
      existing,
      [bank],
      '2026-12-26',
    );

    expect(plan.transactionsToCreate).toHaveLength(1);
    expect(plan.transactionsToCreate[0].date).toBe('2026-12-15');
    expect(plan.transactionsToCreate[0].isAutomatic).toBe(true);
    expect(plan.ruleUpdates).toEqual([{ id: 'rule-salary', nextRunDate: '2027-01-15' }]);
  });
});

describe('format parsing, custom ranges & CSV/JSON export', () => {
  it('parses and formats COP (with 2 decimals) and USD typing inputs while stripping text', () => {
    expect(parseAmountInput('1.500.000', false)).toBe(1_500_000);
    expect(parseAmountInput('124.500,16', false)).toBe(124_500.16);
    expect(parseAmountInput('124500,16', false)).toBe(124_500.16);
    expect(parseAmountInput('12.50', true)).toBe(12.5);
    expect(parseAmountInput('12,50', true)).toBe(12.5);
    expect(parseAmountInput('4200', true)).toBe(4200);

    expect(formatTypingCop('abc150000xyz')).toBe('150.000');
    expect(formatTypingCop('124500,16')).toBe('124.500,16');
    expect(formatTypingCop('124500,169')).toBe('124.500,16');
    expect(formatTypingCop('124.500.')).toBe('124.500,');
    // Backspace on thousand separator must not turn into decimal
    expect(formatTypingCop('124.50')).toBe('12.450');
    expect(formatTypingCop('4200')).toBe('4.200');
    expect(formatTypingCop('0012000')).toBe('12.000');
    expect(formatTypingCop('solo texto')).toBe('');
    expect(formatTypingCop('1234567890123456', 12)).toBe('123.456.789.012');

    expect(formatInputInitial(124_500.16, 'COP')).toBe('124.500,16');
    expect(formatInputInitial(124_500, 'COP')).toBe('124.500');
    expect(formatMoney(124_500.16, 'COP')).toBe('$ 124.500,16');
    expect(formatMoney(124_500, 'COP')).toBe('$ 124.500');

    expect(formatTypingUsd('abc1250,559')).toBe('1250.55');
    expect(formatTypingUsd('1250.')).toBe('1250.');
    expect(formatTypingUsd('12500')).toBe('12500');
    expect(formatTypingUsd('texto')).toBe('');
  });

  it('computes custom date range stats with adaptive daily/weekly/monthly buckets', () => {
    const categories: Category[] = [
      {
        id: 'c1',
        name: 'Comida',
        type: 'expense',
        color: '#C44536',
        sortOrder: 0,
        archived: false,
        createdAt: '2026-01-01T00:00:00Z',
      },
    ];
    const txs: Transaction[] = [
      makeTx({
        id: 'prev1',
        type: 'expense',
        categoryId: 'c1',
        date: '2026-12-11',
        amount: 100_000,
        amountCop: 100_000,
      }),
      makeTx({
        id: 'curr1',
        type: 'expense',
        categoryId: 'c1',
        date: '2026-12-16',
        amount: 150_000,
        amountCop: 150_000,
      }),
    ];

    const shortRange = computeCustomRangeStats(
      txs,
      categories,
      [],
      '2026-12-15',
      '2026-12-19',
      'COP',
    );
    expect(shortRange.expense).toBe(150_000);
    expect(shortRange.expenseDeltaPct).toBe(50);
    expect(shortRange.buckets).toHaveLength(5);

    const mediumRange = computeCustomRangeStats(
      txs,
      categories,
      [],
      '2026-12-01',
      '2026-12-28',
      'COP',
    );
    expect(mediumRange.buckets).toHaveLength(4);

    const longRange = computeCustomRangeStats(
      txs,
      categories,
      [],
      '2026-09-01',
      '2026-12-31',
      'COP',
    );
    expect(longRange.buckets).toHaveLength(4);
  });

  it('builds readable UTF-8 BOM CSV and round-trips JSON backup', () => {
    const dataset: FinanceDataset = {
      settings: { defaultUsdRate: 4200, theme: 'dark' },
      accounts: [makeAccount({ id: 'b1', name: 'Nequi' })],
      categories: [],
      subcategories: [],
      recurringRules: [],
      transactions: [
        makeTx({
          id: 'tx1',
          accountId: 'b1',
          type: 'expense',
          description: 'Café, pan',
          amount: 15_000,
          amountCop: 15_000,
        }),
      ],
      debts: [],
    };

    const csv = buildReadableCsv(dataset);
    expect(csv.startsWith('\uFEFFFecha,Tipo,Cuenta')).toBe(true);
    expect(csv).toContain('"Café, pan"');
    expect(csv).toContain('-15000');

    const restored = parseBackupJson(buildBackupJson(dataset));
    expect(restored.accounts[0].name).toBe('Nequi');
    expect(restored.settings.theme).toBe('dark');
    expect(restored.debts).toEqual([]);
  });

  it('summarizes pending debts using remaining balance after partial payments', () => {
    const debts: Debt[] = [
      {
        id: 'd1',
        direction: 'owed_to_me',
        person: 'Juanes',
        note: 'PS5',
        currency: 'COP',
        amount: 2_699_900,
        paidAmount: 1_000_000,
        paymentHistory: [
          {
            id: 'p1',
            amount: 1_000_000,
            date: '2026-12-27',
            note: 'Primer abono',
            createdAt: '2026-12-27T10:00:00Z',
          },
        ],
        date: '2026-11-23',
        settled: false,
        settledAt: null,
        createdAt: '2026-11-23T10:00:00Z',
      },
      {
        id: 'd2',
        direction: 'i_owe',
        person: 'Mamá',
        note: 'Préstamo',
        currency: 'COP',
        amount: 200_000,
        paidAmount: 0,
        paymentHistory: [],
        date: '2026-12-21',
        settled: false,
        settledAt: null,
        createdAt: '2026-12-21T10:00:00Z',
      },
      {
        id: 'd3',
        direction: 'owed_to_me',
        person: 'Carlos',
        note: 'Hotel',
        currency: 'USD',
        amount: 60.25,
        paidAmount: 20,
        paymentHistory: [],
        date: '2026-12-22',
        settled: false,
        settledAt: null,
        createdAt: '2026-12-22T10:00:00Z',
      },
      {
        id: 'd4',
        direction: 'i_owe',
        person: 'Ana',
        note: 'Ya pagado',
        currency: 'COP',
        amount: 90_000,
        paidAmount: 90_000,
        paymentHistory: [],
        date: '2026-12-10',
        settled: true,
        settledAt: '2026-12-15T10:00:00Z',
        createdAt: '2026-12-10T10:00:00Z',
      },
    ];

    const summary = computeDebtsSummary(debts);
    expect(summary.pendingCount).toBe(3);
    expect(summary.owedToMeCop).toBe(1_699_900);
    expect(summary.iOweCop).toBe(200_000);
    expect(summary.owedToMeUsd).toBe(40.25);
    expect(summary.iOweUsd).toBe(0);
  });

  it('preserves optional bank-link metadata on debt payments in backup round-trip and isolates unlinked payments from bank balances', () => {
    const bank = makeAccount({ id: 'b1', name: 'Bancolombia', initialBalance: 1_000_000 });
    const debt: Debt = {
      id: 'd1',
      direction: 'owed_to_me',
      person: 'Juanes',
      note: 'PS5',
      currency: 'COP',
      amount: 2_699_900,
      paidAmount: 1_000_000,
      paymentHistory: [
        {
          id: 'p-linked',
          amount: 600_000,
          date: '2026-12-27',
          note: 'Transferencia',
          createdAt: '2026-12-27T11:00:00Z',
          linkedTransactionId: 'tx-linked',
          linkedAccountId: 'b1',
          linkedAccountName: 'Bancolombia',
        },
        {
          id: 'p-debt-only',
          amount: 400_000,
          date: '2026-12-26',
          note: 'Efectivo sin afectar bancos',
          createdAt: '2026-12-26T10:00:00Z',
        },
      ],
      date: '2026-11-23',
      settled: false,
      settledAt: null,
      createdAt: '2026-11-23T10:00:00Z',
    };

    // Only the linked abono created a real bank transaction; the unlinked one did NOT
    const txs: Transaction[] = [
      makeTx({
        id: 'tx-linked',
        type: 'income',
        accountId: 'b1',
        amount: 600_000,
        amountCop: 600_000,
        date: '2026-12-27',
      }),
    ];

    const balances = computeAllBalances([bank], txs);
    expect(balances.get('b1')).toBe(1_600_000);

    const dataset: FinanceDataset = {
      settings: { defaultUsdRate: 4200, theme: 'system' },
      accounts: [bank],
      categories: [],
      subcategories: [],
      recurringRules: [],
      transactions: txs,
      debts: [debt],
    };

    const restored = parseBackupJson(buildBackupJson(dataset));
    expect(restored.debts[0].paymentHistory[0].linkedTransactionId).toBe('tx-linked');
    expect(restored.debts[0].paymentHistory[0].linkedAccountName).toBe('Bancolombia');
    expect(restored.debts[0].paymentHistory[1].linkedTransactionId).toBeNull();
    expect(restored.debts[0].paymentHistory[1].linkedAccountName).toBeNull();
  });
});
