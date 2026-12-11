import React, { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Search, Undo2 } from 'lucide-react';
import { MONTHLY_FEE_AMOUNT, MonthlyFeeRecord, UserRole } from '../../types';
import {
  formatDisplayDate,
  formatDisplayMonth,
  formatVnd,
  matchesVietnameseSearch,
} from '../../utils/format';

export type MonthlyFeeFilter = 'all' | 'unpaid' | 'paid';

export interface MonthlyFeeSectionProps {
  month: string;
  monthlyFees: MonthlyFeeRecord[];
  role: UserRole;
  busyMemberId: string | null;
  onMarkPaid: (memberId: string) => Promise<void> | void;
  onUnmarkPaid: (memberId: string) => Promise<void> | void;
}

const FILTER_OPTIONS: Array<{ key: MonthlyFeeFilter; label: string }> = [
  { key: 'all', label: 'Tất cả' },
  { key: 'unpaid', label: 'Chưa nộp' },
  { key: 'paid', label: 'Đã nộp' },
];

export const MonthlyFeeSection: React.FC<MonthlyFeeSectionProps> = ({
  month,
  monthlyFees,
  role,
  busyMemberId,
  onMarkPaid,
  onUnmarkPaid,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<MonthlyFeeFilter>('all');

  const canMarkPaid = role === 'treasurer' || role === 'admin';
  const canUnmarkPaid = role === 'admin';

  const counts = useMemo(() => {
    let paid = 0;
    let unpaid = 0;
    for (const item of monthlyFees) {
      if (item.paid) paid += 1;
      else unpaid += 1;
    }
    return { all: monthlyFees.length, paid, unpaid };
  }, [monthlyFees]);

  const filteredFees = useMemo(() => {
    return monthlyFees.filter((item) => {
      if (filter === 'paid' && !item.paid) return false;
      if (filter === 'unpaid' && item.paid) return false;
      if (!searchQuery.trim()) return true;
      return (
        matchesVietnameseSearch(item.memberName, searchQuery) ||
        matchesVietnameseSearch(item.className, searchQuery)
      );
    });
  }, [monthlyFees, filter, searchQuery]);

  return (
    <section
      aria-label="Nộp quỹ tháng"
      className="rounded-2xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="border-b border-slate-100 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900 sm:text-lg">
                Nộp quỹ tháng ({formatVnd(MONTHLY_FEE_AMOUNT)}/tháng)
              </h2>
              <span className="inline-flex items-center rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                {formatDisplayMonth(month)}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {role === 'staff'
                ? 'Chế độ chỉ xem danh sách nộp quỹ tháng.'
                : role === 'treasurer'
                  ? 'Tích "Đã nộp (30.000đ)" để ghi nhận đóng quỹ thành viên.'
                  : 'Tích nộp quỹ hoặc hủy trạng thái đã nộp trực tiếp.'}
            </p>
          </div>

          {/* Filter Pills */}
          <div
            role="group"
            aria-label="Lọc trạng thái nộp quỹ"
            className="inline-flex rounded-xl bg-slate-100 p-1"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setFilter(opt.key)}
                  aria-pressed={active}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    active
                      ? 'bg-white text-indigo-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label} ({counts[opt.key]})
                </button>
              );
            })}
          </div>
        </div>

        {/* Searchbar */}
        <div className="relative mt-3.5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm thành viên theo tên hoặc lớp (hỗ trợ không dấu)..."
            aria-label="Tìm thành viên nộp quỹ"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
      </div>

      {/* Member List */}
      {filteredFees.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-slate-500">
          {monthlyFees.length === 0
            ? 'Chưa có thành viên hoạt động nào.'
            : 'Không tìm thấy thành viên phù hợp với bộ lọc.'}
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {filteredFees.map((fee) => {
            const isBusy = busyMemberId === fee.memberId;
            return (
              <li
                key={fee.id}
                className="flex flex-col gap-3 px-4 py-3.5 transition hover:bg-slate-50/70 sm:flex-row sm:items-center sm:justify-between sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold text-slate-900">
                      {fee.memberName}
                    </span>
                    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                      {fee.className}
                    </span>
                    {fee.paid ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Đã nộp
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                        <Clock className="h-3.5 w-3.5" />
                        Chưa nộp
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-500">
                    {fee.paid ? (
                      <span>
                        Ngày nộp: {fee.paidDate ? formatDisplayDate(fee.paidDate) : 'Đã ghi nhận'}
                        {fee.recordedBy ? ` • Ghi nhận: ${fee.recordedBy}` : ''}
                      </span>
                    ) : (
                      <span>Cần đóng: {formatVnd(fee.amount || MONTHLY_FEE_AMOUNT)}</span>
                    )}
                  </div>
                </div>

                {/* Role-based Action Area */}
                <div className="flex shrink-0 items-center gap-2">
                  {!fee.paid && canMarkPaid ? (
                    <button
                      type="button"
                      disabled={isBusy || busyMemberId !== null}
                      onClick={() => void onMarkPaid(fee.memberId)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:text-sm"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{isBusy ? 'Đang lưu...' : 'Đã nộp (30.000đ)'}</span>
                    </button>
                  ) : null}

                  {fee.paid && canUnmarkPaid ? (
                    <button
                      type="button"
                      disabled={isBusy || busyMemberId !== null}
                      onClick={() => void onUnmarkPaid(fee.memberId)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>{isBusy ? 'Đang hủy...' : 'Hủy nộp'}</span>
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

export default MonthlyFeeSection;
