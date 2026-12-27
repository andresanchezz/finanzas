import type {
  Account,
  RecurrenceFrequency,
  RecurringRule,
  Transaction,
  TransactionInput,
} from '../types/finance';
import {
  addDaysIso,
  addMonthsClampedIso,
  daysInMonth,
  getWeekdayShort,
  pad2,
  parseIsoParts,
} from './dates';
import { roundMoney } from './format';

export interface DueRecurringPlan {
  transactionsToCreate: TransactionInput[];
  ruleUpdates: Array<{ id: string; nextRunDate: string }>;
}

/**
 * Advances a scheduled run date according to frequency.
 * - weekly: +7 days
 * - biweekly: if anchored to Colombian paydays (15 / 30 / 31), alternates 15 <-> end-of-month (max 30); otherwise +14 days
 * - monthly: +1 month clamped to last day of month using preferred dayOfMonth
 */
export function advanceRuleDate(
  fromIso: string,
  frequency: RecurrenceFrequency,
  dayOfMonth?: number | null,
): string {
  if (frequency === 'weekly') {
    return addDaysIso(fromIso, 7);
  }

  if (frequency === 'biweekly') {
    const { year, month, day } = parseIsoParts(fromIso);
    const isQuincena = dayOfMonth === 15 || dayOfMonth === 30 || dayOfMonth === 31;
    if (isQuincena) {
      if (day <= 15) {
        const endDay = Math.min(30, daysInMonth(year, month));
        return `${year}-${pad2(month)}-${pad2(endDay)}`;
      }
      const nextMonthIso = addMonthsClampedIso(`${year}-${pad2(month)}-01`, 1, 15);
      return nextMonthIso;
    }
    return addDaysIso(fromIso, 14);
  }

  return addMonthsClampedIso(fromIso, 1, dayOfMonth ?? parseIsoParts(fromIso).day);
}

export function formatRecurrenceLabel(rule: RecurringRule): string {
  if (rule.frequency === 'monthly') {
    const day = rule.dayOfMonth ?? parseIsoParts(rule.nextRunDate).day;
    return `Mensual · día ${day}`;
  }
  if (rule.frequency === 'biweekly') {
    const isQuincena =
      rule.dayOfMonth === 15 || rule.dayOfMonth === 30 || rule.dayOfMonth === 31;
    return isQuincena ? 'Quincenal (15 y 30)' : 'Cada 14 días';
  }
  const dow = rule.dayOfWeek !== null ? getWeekdayShort(rule.dayOfWeek) : '';
  return dow ? `Semanal · ${dow}` : 'Semanal';
}

const MAX_CATCHUP_OCCURRENCES = 24;

/**
 * Collects all automatic transactions whose scheduled nextRunDate <= todayIso
 * without duplicating any (recurringRuleId, scheduledDate) pair already present.
 */
export function collectDueAutomaticTransactions(
  rules: RecurringRule[],
  existingTransactions: Transaction[],
  accounts: Account[],
  todayIso: string,
): DueRecurringPlan {
  const existingKeys = new Set<string>();
  for (const tx of existingTransactions) {
    if (tx.recurringRuleId && tx.scheduledDate) {
      existingKeys.add(`${tx.recurringRuleId}::${tx.scheduledDate}`);
    }
  }

  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const transactionsToCreate: TransactionInput[] = [];
  const ruleUpdates: Array<{ id: string; nextRunDate: string }> = [];

  for (const rule of rules) {
    if (!rule.active) continue;
    const srcAccount = accountMap.get(rule.accountId);
    if (!srcAccount || srcAccount.archived) continue;
    if (rule.type === 'transfer' && rule.destinationAccountId) {
      const dst = accountMap.get(rule.destinationAccountId);
      if (!dst || dst.archived) continue;
    }

    let cursor = rule.nextRunDate;
    let steps = 0;

    while (cursor <= todayIso && steps < MAX_CATCHUP_OCCURRENCES) {
      const key = `${rule.id}::${cursor}`;
      if (!existingKeys.has(key)) {
        const computedCop =
          rule.currency === 'USD' && rule.exchangeRate
            ? roundMoney(rule.amount * rule.exchangeRate, 'COP')
            : rule.currency === 'COP'
              ? roundMoney(rule.amount, 'COP')
              : roundMoney(rule.amountCop || 0, 'COP');

        transactionsToCreate.push({
          type: rule.type,
          accountId: rule.accountId,
          destinationAccountId: rule.destinationAccountId,
          categoryId: rule.categoryId,
          subcategoryId: rule.subcategoryId,
          description: rule.description,
          date: cursor,
          currency: rule.currency,
          amount: roundMoney(rule.amount, rule.currency),
          exchangeRate: rule.exchangeRate,
          originalUsdAmount: null,
          amountCop: computedCop,
          destinationAmount: rule.destinationAmount,
          recurringRuleId: rule.id,
          scheduledDate: cursor,
          isAutomatic: true,
        });
        existingKeys.add(key);
      }

      cursor = advanceRuleDate(cursor, rule.frequency, rule.dayOfMonth);
      steps += 1;
    }

    if (steps > 0 && cursor !== rule.nextRunDate) {
      ruleUpdates.push({ id: rule.id, nextRunDate: cursor });
    }
  }

  return { transactionsToCreate, ruleUpdates };
}
