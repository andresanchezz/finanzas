import React from 'react';
import { ArrowRightLeft, Repeat } from 'lucide-react';
import { formatMoney, formatRate } from '../../lib/format';
import type {
  Account,
  Category,
  Subcategory,
  Transaction,
} from '../../types/finance';

interface TransactionRowProps {
  transaction: Transaction;
  accountsById: Map<string, Account>;
  categoriesById: Map<string, Category>;
  subcategoriesById: Map<string, Subcategory>;
  perspectiveAccountId?: string;
  onSelect: (tx: Transaction) => void;
}

export const TransactionRow: React.FC<TransactionRowProps> = ({
  transaction: tx,
  accountsById,
  categoriesById,
  subcategoriesById,
  perspectiveAccountId,
  onSelect,
}) => {
  const srcAccount = accountsById.get(tx.accountId);
  const dstAccount = tx.destinationAccountId
    ? accountsById.get(tx.destinationAccountId)
    : undefined;
  const category = tx.categoryId ? categoriesById.get(tx.categoryId) : undefined;
  const subcategory = tx.subcategoryId
    ? subcategoriesById.get(tx.subcategoryId)
    : undefined;

  const isIncomingTransfer =
    tx.type === 'transfer' &&
    Boolean(perspectiveAccountId) &&
    tx.destinationAccountId === perspectiveAccountId;

  let title = tx.description.trim();
  if (!title) {
    if (tx.type === 'transfer') {
      title = `${srcAccount?.name ?? 'Cuenta'} → ${dstAccount?.name ?? 'Cuenta'}`;
    } else {
      title = category?.name ?? (tx.type === 'income' ? 'Ingreso' : 'Gasto');
    }
  }

  const metaParts: string[] = [];
  if (tx.type === 'transfer') {
    if (perspectiveAccountId) {
      metaParts.push(
        isIncomingTransfer
          ? `Desde ${srcAccount?.name ?? 'otra cuenta'}`
          : `Hacia ${dstAccount?.name ?? 'otra cuenta'}`,
      );
    } else {
      metaParts.push(`${srcAccount?.name ?? '?'} → ${dstAccount?.name ?? '?'}`);
    }
  } else {
    if (category) {
      metaParts.push(
        subcategory ? `${category.name} · ${subcategory.name}` : category.name,
      );
    }
    if (!perspectiveAccountId && srcAccount) {
      metaParts.push(srcAccount.name);
    }
  }

  let displayAmount = tx.amount;
  let displayCurrency = tx.currency;
  let sign = '';
  let colorClass = '';

  if (tx.type === 'income') {
    sign = '+';
    colorClass = 'text-income';
  } else if (tx.type === 'expense') {
    sign = '-';
    colorClass = 'text-expense';
  } else {
    colorClass = 'text-transfer';
    if (perspectiveAccountId) {
      if (isIncomingTransfer) {
        sign = '+';
        displayAmount = tx.destinationAmount ?? tx.amount;
        displayCurrency = dstAccount?.currency ?? tx.currency;
      } else {
        sign = '-';
      }
    }
  }

  // Show rate/COP context on USD movements and cross-currency transfers
  let secondaryText: string | null = null;
  if (
    tx.type === 'transfer' &&
    dstAccount &&
    srcAccount &&
    srcAccount.currency !== dstAccount.currency
  ) {
    const rateSuffix = tx.exchangeRate ? ` · ${formatRate(tx.exchangeRate)}` : '';
    secondaryText = isIncomingTransfer
      ? `${formatMoney(tx.amount, srcAccount.currency)}${rateSuffix}`
      : `${formatMoney(tx.destinationAmount ?? tx.amount, dstAccount.currency)}${rateSuffix}`;
  } else if (displayCurrency === 'USD') {
    if (tx.type === 'income' && tx.amountCop === 0 && (tx.exchangeRate === 0 || tx.exchangeRate === null)) {
      secondaryText = 'Gratis · costo $ 0';
    } else if (tx.exchangeRate && tx.exchangeRate > 0) {
      secondaryText = `${formatMoney(tx.amountCop, 'COP')} · @ ${formatRate(tx.exchangeRate)}`;
    }
  }

  return (
    <button type="button" className="tx-row" onClick={() => onSelect(tx)}>
      {tx.type === 'transfer' ? (
        <ArrowRightLeft size={14} className="text-transfer" style={{ flexShrink: 0 }} />
      ) : (
        <span
          className="tx-dot"
          style={{ backgroundColor: category?.color ?? 'var(--ink-muted)' }}
        />
      )}

      <div className="tx-main">
        <div className="tx-title">
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</span>
          {tx.isAutomatic && (
            <span className="auto-badge" title="Movimiento automático">
              <Repeat size={9} style={{ verticalAlign: '-1px', marginRight: 2 }} />
              Auto
            </span>
          )}
        </div>
        {metaParts.length > 0 && <div className="tx-meta">{metaParts.join(' · ')}</div>}
      </div>

      <div className="tx-right">
        <div className={`tx-amount amount ${colorClass}`}>
          {sign}
          {formatMoney(displayAmount, displayCurrency)}
        </div>
        {secondaryText && <div className="tx-sub-amount mono">{secondaryText}</div>}
      </div>
    </button>
  );
};
