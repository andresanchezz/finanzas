import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { UsdStagedBasis } from '../../lib/finance';
import { formatMoney, formatRate } from '../../lib/format';
import type { Account } from '../../types/finance';

interface AccountCardProps {
  account: Account;
  balance: number;
  usdBasis?: UsdStagedBasis;
  onOpen: (account: Account) => void;
}

export const AccountCard: React.FC<AccountCardProps> = ({
  account,
  balance,
  usdBasis,
  onOpen,
}) => {
  const isCard = account.type === 'credit_card';
  const isUsd = account.currency === 'USD';

  const statusText = isCard
    ? balance < 0
      ? 'Deuda'
      : balance > 0
        ? 'Saldo a favor'
        : null
    : isUsd && usdBasis?.weightedAvgRate
      ? `Prom. ${formatRate(usdBasis.weightedAvgRate)}`
      : null;

  return (
    <button
      type="button"
      className="account-card"
      style={{ backgroundColor: account.color }}
      onClick={() => onOpen(account)}
    >
      <div className="account-card-body">
        <div className="account-info">
          <div className="account-name">
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {account.name}
            </span>
            {isUsd && <span className="account-card-badge">USD</span>}
          </div>
          {statusText && <div className="account-sub">{statusText}</div>}
        </div>

        <div className="row-gap" style={{ gap: 6 }}>
          <div className="account-balance-col">
            <div className="account-balance amount">
              {formatMoney(balance, account.currency)}
            </div>
            {isUsd && usdBasis && usdBasis.copBasis !== 0 && (
              <div className="account-sub mono">
                {formatMoney(usdBasis.copBasis, 'COP')}
              </div>
            )}
          </div>
          <ChevronRight size={17} className="account-card-chevron" />
        </div>
      </div>
    </button>
  );
};
