import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import {
  addMonthsClampedIso,
  formatDisplayDate,
  formatPeriodLabel,
  getMonthCalendarGrid,
  parseIsoParts,
  todayIso,
} from '../../lib/dates';
import { groupTransactionsByDay } from '../../lib/finance';
import { formatMoney } from '../../lib/format';
import type {
  Account,
  Category,
  Currency,
  Subcategory,
  Transaction,
} from '../../types/finance';
import { TransactionRow } from '../transactions/TransactionRow';

interface CalendarPanelProps {
  transactions: Transaction[];
  currency: Currency;
  accountsById: Map<string, Account>;
  categoriesById: Map<string, Category>;
  subcategoriesById: Map<string, Subcategory>;
  perspectiveAccountId?: string;
  onSelectTransaction: (tx: Transaction) => void;
  onAddOnDate: (dateIso: string) => void;
}

const WEEKDAY_HEADERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export const CalendarPanel: React.FC<CalendarPanelProps> = ({
  transactions,
  currency,
  accountsById,
  categoriesById,
  subcategoriesById,
  perspectiveAccountId,
  onSelectTransaction,
  onAddOnDate,
}) => {
  const today = todayIso();
  const [monthAnchor, setMonthAnchor] = useState(today);
  const [selectedDate, setSelectedDate] = useState(today);

  const { year, month } = parseIsoParts(monthAnchor);
  const cells = useMemo(() => getMonthCalendarGrid(year, month), [year, month]);
  const byDay = useMemo(
    () => groupTransactionsByDay(transactions, currency),
    [transactions, currency],
  );

  const selectedDaySummary = byDay.get(selectedDate);

  return (
    <div className="chart-card">
      <div className="chart-head">
        <h2 className="chart-title">Calendario diario</h2>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          style={{ height: 28 }}
          onClick={() => {
            setMonthAnchor(today);
            setSelectedDate(today);
          }}
        >
          Hoy
        </button>
      </div>

      <div className="period-nav">
        <button
          type="button"
          className="btn-icon"
          style={{ width: 32, height: 32, border: 'none' }}
          aria-label="Mes anterior"
          onClick={() => setMonthAnchor((prev) => addMonthsClampedIso(prev, -1, 1))}
        >
          <ChevronLeft size={16} />
        </button>
        <span className="period-nav-label">
          {formatPeriodLabel('month', monthAnchor)}
        </span>
        <button
          type="button"
          className="btn-icon"
          style={{ width: 32, height: 32, border: 'none' }}
          aria-label="Mes siguiente"
          onClick={() => setMonthAnchor((prev) => addMonthsClampedIso(prev, 1, 1))}
        >
          <ChevronRight size={16} />
        </button>
      </div>

      <div>
        <div className="calendar-weekdays">
          {WEEKDAY_HEADERS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="calendar-grid">
          {cells.map((cell) => {
            const summary = byDay.get(cell.iso);
            const isSelected = cell.iso === selectedDate;
            const isToday = cell.iso === today;

            return (
              <button
                key={cell.iso}
                type="button"
                className={`calendar-cell ${cell.inMonth ? '' : 'out-month'} ${
                  isToday ? 'is-today' : ''
                } ${isSelected ? 'selected' : ''}`}
                onClick={() => {
                  setSelectedDate(cell.iso);
                  if (!cell.inMonth) setMonthAnchor(cell.iso);
                }}
              >
                <span className="mono">{cell.day}</span>
                <span className="calendar-dots">
                  {summary && summary.income > 0 && <span className="cal-dot inc" />}
                  {summary && summary.expense > 0 && <span className="cal-dot exp" />}
                  {summary && summary.hasTransfer && <span className="cal-dot trf" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="divider" />

      {/* Selected Day Movements */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div className="row-between">
          <strong style={{ fontSize: 14 }}>{formatDisplayDate(selectedDate)}</strong>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onAddOnDate(selectedDate)}
          >
            <Plus size={14} />
            Agregar
          </button>
        </div>

        {selectedDaySummary &&
          (selectedDaySummary.income > 0 || selectedDaySummary.expense > 0) && (
            <div className="kv-list" style={{ background: 'var(--surface-alt)' }}>
              {selectedDaySummary.income > 0 && (
                <div className="kv-row" style={{ padding: '8px 12px' }}>
                  <span className="kv-label" style={{ fontSize: 12.5 }}>Ingresos del día</span>
                  <span className="mono text-income" style={{ fontWeight: 600, fontSize: 13.5 }}>
                    +{formatMoney(selectedDaySummary.income, currency)}
                  </span>
                </div>
              )}
              {selectedDaySummary.expense > 0 && (
                <div className="kv-row" style={{ padding: '8px 12px' }}>
                  <span className="kv-label" style={{ fontSize: 12.5 }}>Egresos del día</span>
                  <span className="mono text-expense" style={{ fontWeight: 600, fontSize: 13.5 }}>
                    -{formatMoney(selectedDaySummary.expense, currency)}
                  </span>
                </div>
              )}
            </div>
          )}

        {!selectedDaySummary || selectedDaySummary.transactions.length === 0 ? (
          <div className="empty-state" style={{ padding: '14px 12px' }}>
            Sin movimientos registrados este día.
          </div>
        ) : (
          <div className="tx-list">
            {selectedDaySummary.transactions.map((tx) => (
              <TransactionRow
                key={tx.id}
                transaction={tx}
                accountsById={accountsById}
                categoriesById={categoriesById}
                subcategoriesById={subcategoriesById}
                perspectiveAccountId={perspectiveAccountId}
                onSelect={onSelectTransaction}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
