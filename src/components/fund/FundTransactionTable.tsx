import React, { useMemo, useState } from 'react';
import { Calendar, Eye, Pencil, Receipt, Trash2 } from 'lucide-react';
import { FundTransaction, TransactionType, UserRole } from '../../types';
import { formatDisplayDate, formatDisplayMonth, formatSignedVnd } from '../../utils/format';
import { getTransactionTypeMeta } from './fundHelpers';

export type TransactionTypeFilter = 'all' | TransactionType;
export type TransactionScopeFilter = 'month' | 'all';

export interface FundTransactionTableProps {
  month: string;
  transactions: FundTransaction[];
  role: UserRole;
  onSelectTransaction: (tx: FundTransaction) => void;
  onEditTransaction: (tx: FundTransaction) => void;
  onDeleteTransaction: (tx: FundTransaction) => void;
}

const TYPE_FILTERS: Array<{ key: TransactionTypeFilter; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'monthly_fee', label: 'Nộp quỹ' },
  { key: 'deposit', label: 'Thêm quỹ' },
  { key: 'withdraw', label: 'Rút quỹ' },
  { key: 'admin_adjust', label: 'Điều chỉnh' },
];

export const FundTransactionTable: React.FC<FundTransactionTableProps> = ({
  month,
  transactions,
  role,
  onSelectTransaction,
  onEditTransaction,
  onDeleteTransaction,
}) => {
  const [typeFilter, setTypeFilter] = useState<TransactionTypeFilter>('all');
  const [scopeFilter, setScopeFilter] = useState<TransactionScopeFilter>('month');

  const isAdmin = role === 'admin';

  const filteredTransactions = useMemo(() => {
    return transactions.filter((tx) => {
      if (scopeFilter === 'month' && tx.month !== month) return false;
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      return true;
    });
  }, [transactions, scopeFilter, typeFilter, month]);

  return (
    <section
      aria-label="Lịch sử giao dịch quỹ"
      className="rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="border-b border-slate-100 p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                Lịch sử giao dịch quỹ
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Bấm vào bất kỳ giao dịch nào để xem chi tiết lý do, người ghi nhận và ngày giờ.
            </p>
          </div>

          {/* Scope Toggle */}
          <div
            role="group"
            aria-label="Phạm vi thời gian giao dịch"
            className="inline-flex self-start rounded-xl bg-slate-100 p-1"
          >
            <button
              type="button"
              onClick={() => setScopeFilter('month')}
              aria-pressed={scopeFilter === 'month'}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                scopeFilter === 'month'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tháng đang chọn ({formatDisplayMonth(month)})
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              aria-pressed={scopeFilter === 'all'}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                scopeFilter === 'all'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Tất cả
            </button>
          </div>
        </div>

        {/* Type Filter Pills */}
        <div
          role="group"
          aria-label="Lọc theo loại giao dịch"
          className="mt-3.5 flex flex-wrap gap-1.5"
        >
          {TYPE_FILTERS.map((opt) => {
            const active = typeFilter === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTypeFilter(opt.key)}
                aria-pressed={active}
                className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {filteredTransactions.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-slate-500">
          Chưa có giao dịch quỹ nào phù hợp với bộ lọc.
        </div>
      ) : (
        <div className="p-3 sm:p-0">
          <table className="block w-full border-collapse text-left md:table">
            <thead className="hidden border-b border-slate-200 bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500 md:table-header-group">
              <tr>
                <th className="px-5 py-3.5">Loại</th>
                <th className="px-4 py-3.5">Người nộp / Tài trợ / Rút</th>
                <th className="px-4 py-3.5 text-right">Số tiền</th>
                <th className="px-4 py-3.5">Ngày nộp/rút</th>
                {isAdmin ? <th className="px-5 py-3.5 text-right">Thao tác</th> : null}
              </tr>
            </thead>
            <tbody className="block space-y-2.5 md:table-row-group md:space-y-0 md:divide-y md:divide-slate-100">
              {filteredTransactions.map((tx) => {
                const meta = getTransactionTypeMeta(tx.type);
                const isPositive = tx.amount >= 0;

                return (
                  <tr
                    key={tx.id}
                    onClick={() => onSelectTransaction(tx)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectTransaction(tx);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`Xem chi tiết giao dịch ${meta.label} - ${tx.actorName}`}
                    className="block cursor-pointer rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm transition hover:bg-indigo-50/40 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-indigo-500 md:table-row md:rounded-none md:border-0 md:p-0 md:shadow-none"
                  >
                    {/* Type Badge */}
                    <td className="flex items-center justify-between gap-2 md:table-cell md:px-5 md:py-3.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {/* Mobile-only amount shown inline at top right */}
                      <span
                        className={`text-sm font-bold tabular-nums md:hidden ${
                          isPositive ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {formatSignedVnd(tx.amount)}
                      </span>
                    </td>

                    {/* Actor Name */}
                    <td className="mt-2 block md:mt-0 md:table-cell md:px-4 md:py-3.5">
                      <div className="text-sm font-semibold text-slate-900">
                        {tx.actorName || 'Không rõ'}
                      </div>
                      {tx.reason ? (
                        <div className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                          {tx.reason}
                        </div>
                      ) : null}
                    </td>

                    {/* Desktop Signed Amount */}
                    <td
                      className={`hidden text-right text-sm font-bold tabular-nums md:table-cell md:px-4 md:py-3.5 ${
                        isPositive ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {formatSignedVnd(tx.amount)}
                    </td>

                    {/* Date */}
                    <td className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500 md:mt-0 md:table-cell md:px-4 md:py-3.5 md:text-sm md:text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-slate-400 md:hidden" />
                        <span>{formatDisplayDate(tx.date)}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 md:hidden">
                        <Eye className="h-3.5 w-3.5" />
                        Chi tiết
                      </span>
                    </td>

                    {/* Admin-only Edit & Delete */}
                    {isAdmin ? (
                      <td className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5 md:mt-0 md:table-cell md:border-t-0 md:px-5 md:py-3.5 md:pt-3.5 md:text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditTransaction(tx);
                            }}
                            aria-label={`Sửa giao dịch ${tx.actorName}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteTransaction(tx);
                            }}
                            aria-label={`Xóa giao dịch ${tx.actorName}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

export default FundTransactionTable;
