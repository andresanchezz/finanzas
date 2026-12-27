import type {
  Account,
  Category,
  Currency,
  Debt,
  PeriodKind,
  Subcategory,
  Transaction,
} from '../types/finance';
import {
  addDaysIso,
  addMonthsClampedIso,
  daysBetweenIso,
  daysInMonth,
  getMonthShort,
  getPeriodRange,
  pad2,
  parseIsoParts,
  shiftPeriodAnchor,
  type DateRange,
} from './dates';
import { roundMoney } from './format';

export interface PortfolioSummary {
  banksCop: number;
  banksUsd: number;
  hasUsdAccounts: boolean;
  hasUsdCreditCards: boolean;
  creditCardsCop: number; // typically <= 0
  creditCardsUsd: number; // typically <= 0
  creditCardsDebtCop: number; // >= 0
  creditCardsDebtUsd: number; // >= 0
  netWorthCop: number;
  netWorthUsd: number;
}

export interface DebtsSummary {
  owedToMeCop: number;
  iOweCop: number;
  owedToMeUsd: number;
  iOweUsd: number;
  pendingCount: number;
}

export interface AccountPeriodTotals {
  incomeNative: number;
  expenseNative: number;
}

export interface SubcategoryBreakdown {
  subcategoryId: string | null;
  name: string;
  amount: number;
  percentage: number;
}

export interface CategoryBreakdown {
  categoryId: string | null;
  name: string;
  color: string;
  amount: number;
  percentage: number;
  prevAmount: number;
  deltaPct: number | null;
  subcategories: SubcategoryBreakdown[];
}

export interface ColumnBucket {
  key: string;
  label: string;
  fullLabel: string;
  income: number;
  expense: number;
  startDate: string;
  endDate: string;
}

export interface GlobalPeriodStats {
  currency: Currency;
  range: DateRange;
  prevRange: DateRange;
  income: number;
  expense: number;
  net: number;
  prevIncome: number;
  prevExpense: number;
  incomeDeltaPct: number | null;
  expenseDeltaPct: number | null;
  expenseByCategory: CategoryBreakdown[];
  incomeByCategory: CategoryBreakdown[];
  buckets: ColumnBucket[];
}

export interface DaySummary {
  iso: string;
  income: number;
  expense: number;
  hasTransfer: boolean;
  count: number;
  transactions: Transaction[];
}

export function isDateInRange(iso: string, range: DateRange): boolean {
  return iso >= range.start && iso <= range.end;
}

export interface UsdStagedBasis {
  usdBalance: number;
  copBasis: number;
  weightedAvgRate: number | null;
  purchasedUsd: number;
  purchasedCop: number;
  purchaseAvgRate: number | null;
  freeUsd: number;
  totalSpentUsd: number;
  totalSpentCostCop: number;
  totalSpentMarketCop: number;
}

/**
 * Computes the staged historical COP value, purchase avg rate, free USD bonus impact,
 * effective weighted average entry rate, and real COP cost of USD spending.
 */
export function computeUsdStagedBasis(
  account: Account,
  transactions: Transaction[],
): UsdStagedBasis {
  if (account.currency !== 'USD') {
    const bal = computeAccountBalance(account, transactions);
    return {
      usdBalance: bal,
      copBasis: roundMoney(bal, 'COP'),
      weightedAvgRate: null,
      purchasedUsd: 0,
      purchasedCop: 0,
      purchaseAvgRate: null,
      freeUsd: 0,
      totalSpentUsd: 0,
      totalSpentCostCop: 0,
      totalSpentMarketCop: 0,
    };
  }

  let usdBalance = account.initialBalance;
  const initHasRate =
    account.initialExchangeRate !== null && account.initialExchangeRate > 0;
  let copBasis = initHasRate
    ? account.initialBalance * account.initialExchangeRate!
    : 0;
  let purchasedUsd = account.initialBalance > 0 && initHasRate ? account.initialBalance : 0;
  let purchasedCop = account.initialBalance > 0 && initHasRate ? copBasis : 0;
  let freeUsd =
    account.initialBalance > 0 && !initHasRate ? account.initialBalance : 0;
  let totalSpentUsd = 0;
  let totalSpentCostCop = 0;
  let totalSpentMarketCop = 0;

  const chronological = transactions
    .filter(
      (tx) => tx.accountId === account.id || tx.destinationAccountId === account.id,
    )
    .slice()
    .sort((a, b) =>
      a.date === b.date
        ? a.createdAt.localeCompare(b.createdAt)
        : a.date.localeCompare(b.date),
    );

  for (const tx of chronological) {
    const isIn =
      (tx.type === 'income' && tx.accountId === account.id) ||
      (tx.type === 'transfer' && tx.destinationAccountId === account.id);
    const isOut =
      (tx.type === 'expense' && tx.accountId === account.id) ||
      (tx.type === 'transfer' && tx.accountId === account.id);

    if (isIn) {
      const inUsd =
        tx.type === 'transfer' ? (tx.destinationAmount ?? tx.amount) : tx.amount;
      const isFreeBonus =
        tx.type === 'income' &&
        tx.amountCop === 0 &&
        (tx.exchangeRate === 0 || tx.exchangeRate === null);
      const inCop = isFreeBonus
        ? 0
        : tx.amountCop > 0
          ? tx.amountCop
          : tx.exchangeRate && tx.exchangeRate > 0
            ? inUsd * tx.exchangeRate
            : 0;

      if (isFreeBonus) {
        freeUsd += inUsd;
      } else if (inCop > 0) {
        purchasedUsd += inUsd;
        purchasedCop += inCop;
      }

      if (usdBalance < 0) {
        const debtUsd = -usdBalance;
        const payRatio = Math.min(1, inUsd / debtUsd);
        copBasis -= copBasis * payRatio;
        const remainingInUsd = Math.max(0, inUsd - debtUsd);
        usdBalance += inUsd;
        if (remainingInUsd > 0 && inUsd > 0) {
          copBasis += inCop * (remainingInUsd / inUsd);
        }
      } else {
        usdBalance += inUsd;
        copBasis += inCop;
      }
    } else if (isOut) {
      const outUsd = tx.amount;
      const outMarketCop =
        tx.amountCop > 0
          ? tx.amountCop
          : tx.exchangeRate && tx.exchangeRate > 0
            ? outUsd * tx.exchangeRate
            : 0;

      let realizedCostCop = outMarketCop;

      if (usdBalance > 0) {
        if (outUsd <= usdBalance) {
          realizedCostCop = (copBasis / usdBalance) * outUsd;
          copBasis -= realizedCostCop;
          usdBalance -= outUsd;
        } else {
          const coveredCost = copBasis;
          const extraDebtUsd = outUsd - usdBalance;
          const extraCost = outMarketCop * (extraDebtUsd / outUsd);
          realizedCostCop = coveredCost + extraCost;
          usdBalance = -extraDebtUsd;
          copBasis = -extraCost;
        }
      } else {
        usdBalance -= outUsd;
        copBasis -= outMarketCop;
      }

      if (tx.type === 'expense') {
        totalSpentUsd += outUsd;
        totalSpentCostCop += realizedCostCop;
        totalSpentMarketCop += outMarketCop;
      }
    }
  }

  const roundedUsd = roundMoney(usdBalance, 'USD');
  const roundedCop = Math.abs(roundedUsd) < 0.005 ? 0 : roundMoney(copBasis, 'COP');
  const avgRate =
    Math.abs(roundedUsd) >= 0.01 && roundedCop !== 0
      ? roundMoney(Math.abs(roundedCop / roundedUsd), 'COP')
      : account.initialExchangeRate && account.initialExchangeRate > 0
        ? roundMoney(account.initialExchangeRate, 'COP')
        : null;
  const purchaseAvgRate =
    purchasedUsd >= 0.01 && purchasedCop > 0
      ? roundMoney(purchasedCop / purchasedUsd, 'COP')
      : null;

  return {
    usdBalance: roundedUsd,
    copBasis: roundedCop,
    weightedAvgRate: avgRate,
    purchasedUsd: roundMoney(purchasedUsd, 'USD'),
    purchasedCop: roundMoney(purchasedCop, 'COP'),
    purchaseAvgRate,
    freeUsd: roundMoney(freeUsd, 'USD'),
    totalSpentUsd: roundMoney(totalSpentUsd, 'USD'),
    totalSpentCostCop: roundMoney(totalSpentCostCop, 'COP'),
    totalSpentMarketCop: roundMoney(totalSpentMarketCop, 'COP'),
  };
}

export function computeAccountBalance(
  account: Account,
  transactions: Transaction[],
): number {
  let balance = account.initialBalance;
  for (const tx of transactions) {
    if (tx.type === 'income' && tx.accountId === account.id) {
      balance += tx.amount;
    } else if (tx.type === 'expense' && tx.accountId === account.id) {
      balance -= tx.amount;
    } else if (tx.type === 'transfer') {
      if (tx.accountId === account.id) {
        balance -= tx.amount;
      }
      if (tx.destinationAccountId === account.id) {
        balance += tx.destinationAmount ?? tx.amount;
      }
    }
  }
  return roundMoney(balance, account.currency);
}

export function computeAllBalances(
  accounts: Account[],
  transactions: Transaction[],
): Map<string, number> {
  const map = new Map<string, number>();
  for (const acc of accounts) {
    map.set(acc.id, acc.initialBalance);
  }
  for (const tx of transactions) {
    if (tx.type === 'income') {
      const prev = map.get(tx.accountId);
      if (prev !== undefined) map.set(tx.accountId, prev + tx.amount);
    } else if (tx.type === 'expense') {
      const prev = map.get(tx.accountId);
      if (prev !== undefined) map.set(tx.accountId, prev - tx.amount);
    } else if (tx.type === 'transfer') {
      const prevSrc = map.get(tx.accountId);
      if (prevSrc !== undefined) map.set(tx.accountId, prevSrc - tx.amount);
      if (tx.destinationAccountId) {
        const prevDst = map.get(tx.destinationAccountId);
        if (prevDst !== undefined) {
          map.set(tx.destinationAccountId, prevDst + (tx.destinationAmount ?? tx.amount));
        }
      }
    }
  }
  for (const acc of accounts) {
    const val = map.get(acc.id) ?? 0;
    map.set(acc.id, roundMoney(val, acc.currency));
  }
  return map;
}

export function computePortfolioSummary(
  accounts: Account[],
  balances: Map<string, number>,
): PortfolioSummary {
  let banksCop = 0;
  let banksUsd = 0;
  let creditCardsCop = 0;
  let creditCardsUsd = 0;
  let hasUsdAccounts = false;
  let hasUsdCreditCards = false;

  for (const acc of accounts) {
    if (acc.archived) continue;
    const native = balances.get(acc.id) ?? acc.initialBalance;
    if (acc.currency === 'USD') {
      hasUsdAccounts = true;
      if (acc.type === 'bank') {
        banksUsd += native;
      } else {
        hasUsdCreditCards = true;
        creditCardsUsd += native;
      }
    } else if (acc.type === 'bank') {
      banksCop += native;
    } else {
      creditCardsCop += native;
    }
  }

  const roundedBanksCop = roundMoney(banksCop, 'COP');
  const roundedCardsCop = roundMoney(creditCardsCop, 'COP');
  const roundedBanksUsd = roundMoney(banksUsd, 'USD');
  const roundedCardsUsd = roundMoney(creditCardsUsd, 'USD');

  return {
    banksCop: roundedBanksCop,
    banksUsd: roundedBanksUsd,
    hasUsdAccounts,
    hasUsdCreditCards,
    creditCardsCop: roundedCardsCop,
    creditCardsUsd: roundedCardsUsd,
    creditCardsDebtCop: roundMoney(Math.max(0, -roundedCardsCop), 'COP'),
    creditCardsDebtUsd: roundMoney(Math.max(0, -roundedCardsUsd), 'USD'),
    netWorthCop: roundMoney(roundedBanksCop + roundedCardsCop, 'COP'),
    netWorthUsd: roundMoney(roundedBanksUsd + roundedCardsUsd, 'USD'),
  };
}

export function getDebtRemaining(debt: Pick<Debt, 'amount' | 'paidAmount' | 'currency'>): number {
  return roundMoney(Math.max(0, debt.amount - (debt.paidAmount || 0)), debt.currency);
}

export function computeDebtsSummary(debts: Debt[]): DebtsSummary {
  let owedToMeCop = 0;
  let iOweCop = 0;
  let owedToMeUsd = 0;
  let iOweUsd = 0;
  let pendingCount = 0;

  for (const d of debts) {
    if (d.settled) continue;
    const remaining = getDebtRemaining(d);
    if (remaining <= 0) continue;
    pendingCount += 1;
    if (d.currency === 'USD') {
      if (d.direction === 'owed_to_me') owedToMeUsd += remaining;
      else iOweUsd += remaining;
    } else if (d.direction === 'owed_to_me') {
      owedToMeCop += remaining;
    } else {
      iOweCop += remaining;
    }
  }

  return {
    owedToMeCop: roundMoney(owedToMeCop, 'COP'),
    iOweCop: roundMoney(iOweCop, 'COP'),
    owedToMeUsd: roundMoney(owedToMeUsd, 'USD'),
    iOweUsd: roundMoney(iOweUsd, 'USD'),
    pendingCount,
  };
}

export function computeAccountPeriodTotals(
  account: Account,
  transactions: Transaction[],
  range: DateRange,
): AccountPeriodTotals {
  let incomeNative = 0;
  let expenseNative = 0;

  for (const tx of transactions) {
    if (!isDateInRange(tx.date, range)) continue;
    if (tx.type === 'income' && tx.accountId === account.id) {
      incomeNative += tx.amount;
    } else if (tx.type === 'expense' && tx.accountId === account.id) {
      expenseNative += tx.amount;
    }
  }

  return {
    incomeNative: roundMoney(incomeNative, account.currency),
    expenseNative: roundMoney(expenseNative, account.currency),
  };
}

function calcDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function buildCategoryBreakdown(
  currentTxs: Transaction[],
  prevTxs: Transaction[],
  categories: Category[],
  subcategories: Subcategory[],
  txType: 'expense' | 'income',
  currency: Currency,
): CategoryBreakdown[] {
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const subMap = new Map(subcategories.map((s) => [s.id, s]));

  const prevByCat = new Map<string, number>();
  for (const tx of prevTxs) {
    if (tx.type !== txType || tx.currency !== currency) continue;
    const key = tx.categoryId ?? '__none__';
    prevByCat.set(key, (prevByCat.get(key) ?? 0) + tx.amount);
  }

  const currByCat = new Map<
    string,
    { amount: number; subs: Map<string, number> }
  >();
  let total = 0;

  for (const tx of currentTxs) {
    if (tx.type !== txType || tx.currency !== currency) continue;
    total += tx.amount;
    const catKey = tx.categoryId ?? '__none__';
    let entry = currByCat.get(catKey);
    if (!entry) {
      entry = { amount: 0, subs: new Map() };
      currByCat.set(catKey, entry);
    }
    entry.amount += tx.amount;
    const subKey = tx.subcategoryId ?? '__none__';
    entry.subs.set(subKey, (entry.subs.get(subKey) ?? 0) + tx.amount);
  }

  const list: CategoryBreakdown[] = [];
  for (const [catKey, data] of currByCat.entries()) {
    const cat = catKey === '__none__' ? null : catMap.get(catKey) ?? null;
    const prevAmount = roundMoney(prevByCat.get(catKey) ?? 0, currency);
    const amount = roundMoney(data.amount, currency);

    const subs: SubcategoryBreakdown[] = [];
    for (const [subKey, subAmt] of data.subs.entries()) {
      const sub = subKey === '__none__' ? null : subMap.get(subKey) ?? null;
      const roundedSub = roundMoney(subAmt, currency);
      subs.push({
        subcategoryId: sub?.id ?? null,
        name: sub?.name ?? 'Sin subcategoría',
        amount: roundedSub,
        percentage: amount > 0 ? Math.round((roundedSub / amount) * 100) : 0,
      });
    }
    subs.sort((a, b) => b.amount - a.amount);

    list.push({
      categoryId: cat?.id ?? null,
      name: cat?.name ?? 'Sin categoría',
      color: cat?.color ?? '#7A7872',
      amount,
      percentage: total > 0 ? Math.round((amount / total) * 1000) / 10 : 0,
      prevAmount,
      deltaPct: calcDeltaPct(amount, prevAmount),
      subcategories: subs,
    });
  }

  list.sort((a, b) => b.amount - a.amount);
  return list;
}

function populateBucketTotals(
  buckets: ColumnBucket[],
  txs: Transaction[],
  currency: Currency,
): ColumnBucket[] {
  for (const tx of txs) {
    if (tx.type === 'transfer' || tx.currency !== currency) continue;
    for (const b of buckets) {
      if (tx.date >= b.startDate && tx.date <= b.endDate) {
        if (tx.type === 'income') b.income += tx.amount;
        else if (tx.type === 'expense') b.expense += tx.amount;
        break;
      }
    }
  }
  for (const b of buckets) {
    b.income = roundMoney(b.income, currency);
    b.expense = roundMoney(b.expense, currency);
  }
  return buckets;
}

function buildColumnBuckets(
  kind: PeriodKind,
  range: DateRange,
  txs: Transaction[],
  currency: Currency,
): ColumnBucket[] {
  const buckets: ColumnBucket[] = [];

  if (kind === 'week') {
    const labels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    for (let i = 0; i < 7; i++) {
      const dayIso = addDaysIso(range.start, i);
      const { day, month } = parseIsoParts(dayIso);
      buckets.push({
        key: dayIso,
        label: labels[i],
        fullLabel: `${labels[i]} ${day} ${getMonthShort(month)}`,
        income: 0,
        expense: 0,
        startDate: dayIso,
        endDate: dayIso,
      });
    }
  } else if (kind === 'month') {
    const { year, month } = parseIsoParts(range.start);
    const totalDays = daysInMonth(year, month);
    const monthStr = getMonthShort(month);
    const ranges: Array<[number, number]> = [
      [1, 7],
      [8, 14],
      [15, 21],
      [22, Math.min(28, totalDays)],
    ];
    if (totalDays > 28) {
      ranges.push([29, totalDays]);
    }
    ranges.forEach(([s, e], idx) => {
      const startDate = `${year}-${pad2(month)}-${pad2(s)}`;
      const endDate = `${year}-${pad2(month)}-${pad2(e)}`;
      buckets.push({
        key: `w${idx + 1}`,
        label: `S${idx + 1}`,
        fullLabel: `${s}–${e} ${monthStr}`,
        income: 0,
        expense: 0,
        startDate,
        endDate,
      });
    });
  } else {
    const { year } = parseIsoParts(range.start);
    for (let m = 1; m <= 12; m++) {
      const last = daysInMonth(year, m);
      const short = getMonthShort(m);
      buckets.push({
        key: `${year}-${pad2(m)}`,
        label: short.charAt(0).toUpperCase() + short.slice(1, 3),
        fullLabel: `${short.charAt(0).toUpperCase() + short.slice(1)} ${year}`,
        income: 0,
        expense: 0,
        startDate: `${year}-${pad2(m)}-01`,
        endDate: `${year}-${pad2(m)}-${pad2(last)}`,
      });
    }
  }

  return populateBucketTotals(buckets, txs, currency);
}

function buildCustomRangeBuckets(
  range: DateRange,
  txs: Transaction[],
  currency: Currency,
): ColumnBucket[] {
  const spanDays = Math.max(0, daysBetweenIso(range.start, range.end)) + 1;
  const buckets: ColumnBucket[] = [];

  if (spanDays <= 14) {
    for (let i = 0; i < spanDays; i++) {
      const dayIso = addDaysIso(range.start, i);
      const { day, month } = parseIsoParts(dayIso);
      const mShort = getMonthShort(month);
      buckets.push({
        key: dayIso,
        label: String(day),
        fullLabel: `${day} ${mShort}`,
        income: 0,
        expense: 0,
        startDate: dayIso,
        endDate: dayIso,
      });
    }
  } else if (spanDays <= 62) {
    let cursor = range.start;
    let idx = 1;
    while (cursor <= range.end) {
      const candidateEnd = addDaysIso(cursor, 6);
      const endDate = candidateEnd < range.end ? candidateEnd : range.end;
      const s = parseIsoParts(cursor);
      const e = parseIsoParts(endDate);
      const fullLabel =
        s.month === e.month
          ? `${s.day}–${e.day} ${getMonthShort(s.month)}`
          : `${s.day} ${getMonthShort(s.month)} – ${e.day} ${getMonthShort(e.month)}`;
      buckets.push({
        key: `w-${idx}-${cursor}`,
        label: `S${idx}`,
        fullLabel,
        income: 0,
        expense: 0,
        startDate: cursor,
        endDate,
      });
      cursor = addDaysIso(endDate, 1);
      idx += 1;
    }
  } else {
    const startP = parseIsoParts(range.start);
    const endP = parseIsoParts(range.end);
    let cursorMonth = `${startP.year}-${pad2(startP.month)}-01`;
    const endMonth = `${endP.year}-${pad2(endP.month)}-01`;
    let guard = 0;
    while (cursorMonth <= endMonth && guard < 36) {
      const { year, month } = parseIsoParts(cursorMonth);
      const monthStart = `${year}-${pad2(month)}-01`;
      const monthEnd = `${year}-${pad2(month)}-${pad2(daysInMonth(year, month))}`;
      const startDate = monthStart < range.start ? range.start : monthStart;
      const endDate = monthEnd > range.end ? range.end : monthEnd;
      const short = getMonthShort(month);
      buckets.push({
        key: `${year}-${pad2(month)}`,
        label: short.charAt(0).toUpperCase() + short.slice(1, 3),
        fullLabel: `${short.charAt(0).toUpperCase() + short.slice(1)} ${year}`,
        income: 0,
        expense: 0,
        startDate,
        endDate,
      });
      cursorMonth = addMonthsClampedIso(cursorMonth, 1, 1);
      guard += 1;
    }
  }

  return populateBucketTotals(buckets, txs, currency);
}

function summarizeRange(
  transactions: Transaction[],
  categories: Category[],
  subcategories: Subcategory[],
  range: DateRange,
  prevRange: DateRange,
  currency: Currency,
  buckets: ColumnBucket[],
): GlobalPeriodStats {
  const currentTxs = transactions.filter(
    (t) => isDateInRange(t.date, range) && t.currency === currency,
  );
  const prevTxs = transactions.filter(
    (t) => isDateInRange(t.date, prevRange) && t.currency === currency,
  );

  let income = 0;
  let expense = 0;
  for (const tx of currentTxs) {
    if (tx.type === 'income') income += tx.amount;
    else if (tx.type === 'expense') expense += tx.amount;
  }

  let prevIncome = 0;
  let prevExpense = 0;
  for (const tx of prevTxs) {
    if (tx.type === 'income') prevIncome += tx.amount;
    else if (tx.type === 'expense') prevExpense += tx.amount;
  }

  income = roundMoney(income, currency);
  expense = roundMoney(expense, currency);
  prevIncome = roundMoney(prevIncome, currency);
  prevExpense = roundMoney(prevExpense, currency);

  return {
    currency,
    range,
    prevRange,
    income,
    expense,
    net: roundMoney(income - expense, currency),
    prevIncome,
    prevExpense,
    incomeDeltaPct: calcDeltaPct(income, prevIncome),
    expenseDeltaPct: calcDeltaPct(expense, prevExpense),
    expenseByCategory: buildCategoryBreakdown(
      currentTxs,
      prevTxs,
      categories,
      subcategories,
      'expense',
      currency,
    ),
    incomeByCategory: buildCategoryBreakdown(
      currentTxs,
      prevTxs,
      categories,
      subcategories,
      'income',
      currency,
    ),
    buckets,
  };
}

export function computeCustomRangeStats(
  transactions: Transaction[],
  categories: Category[],
  subcategories: Subcategory[],
  startIso: string,
  endIso: string,
  currency: Currency = 'COP',
): GlobalPeriodStats {
  const safeStart = startIso <= endIso ? startIso : endIso;
  const safeEnd = startIso <= endIso ? endIso : startIso;
  const range: DateRange = { start: safeStart, end: safeEnd };

  const spanDays = Math.max(1, daysBetweenIso(safeStart, safeEnd) + 1);
  const prevEnd = addDaysIso(safeStart, -1);
  const prevStart = addDaysIso(prevEnd, -(spanDays - 1));
  const prevRange: DateRange = { start: prevStart, end: prevEnd };

  const currentTxs = transactions.filter(
    (t) => isDateInRange(t.date, range) && t.currency === currency,
  );
  const buckets = buildCustomRangeBuckets(range, currentTxs, currency);
  return summarizeRange(
    transactions,
    categories,
    subcategories,
    range,
    prevRange,
    currency,
    buckets,
  );
}

export function computeGlobalPeriodStats(
  transactions: Transaction[],
  categories: Category[],
  subcategories: Subcategory[],
  kind: PeriodKind,
  anchorIso: string,
  currency: Currency = 'COP',
): GlobalPeriodStats {
  const range = getPeriodRange(kind, anchorIso);
  const prevAnchor = shiftPeriodAnchor(kind, anchorIso, -1);
  const prevRange = getPeriodRange(kind, prevAnchor);

  const currentTxs = transactions.filter(
    (t) => isDateInRange(t.date, range) && t.currency === currency,
  );
  const buckets = buildColumnBuckets(kind, range, currentTxs, currency);
  return summarizeRange(
    transactions,
    categories,
    subcategories,
    range,
    prevRange,
    currency,
    buckets,
  );
}

export function groupTransactionsByDay(
  transactions: Transaction[],
  currency: Currency = 'COP',
): Map<string, DaySummary> {
  const map = new Map<string, DaySummary>();
  for (const tx of transactions) {
    let summary = map.get(tx.date);
    if (!summary) {
      summary = {
        iso: tx.date,
        income: 0,
        expense: 0,
        hasTransfer: false,
        count: 0,
        transactions: [],
      };
      map.set(tx.date, summary);
    }
    if (tx.type === 'income' && tx.currency === currency) summary.income += tx.amount;
    else if (tx.type === 'expense' && tx.currency === currency) summary.expense += tx.amount;
    else if (tx.type === 'transfer') summary.hasTransfer = true;
    summary.count += 1;
    summary.transactions.push(tx);
  }
  for (const summary of map.values()) {
    summary.income = roundMoney(summary.income, currency);
    summary.expense = roundMoney(summary.expense, currency);
  }
  return map;
}
