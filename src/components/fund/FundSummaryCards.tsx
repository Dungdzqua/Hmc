import React from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  SlidersHorizontal,
  TrendingDown,
  Users,
  Wallet,
} from 'lucide-react';
import { FundSummary, UserRole } from '../../types';
import { formatDisplayMonth, formatVnd } from '../../utils/format';

export interface FundSummaryCardsProps {
  summary: FundSummary;
  role: UserRole;
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onOpenAdjust: () => void;
}

export const FundSummaryCards: React.FC<FundSummaryCardsProps> = ({
  summary,
  role,
  onOpenDeposit,
  onOpenWithdraw,
  onOpenAdjust,
}) => {
  const canWrite = role === 'treasurer' || role === 'admin';
  const isAdmin = role === 'admin';
  const deficitValue = Math.min(0, summary.monthlyDeficit);
  const hasDeficit = deficitValue < 0;
  const progressPercent =
    summary.totalActiveMembers > 0
      ? Math.min(100, Math.round((summary.paidCount / summary.totalActiveMembers) * 100))
      : 100;

  return (
    <section aria-label="Tổng quan quỹ CLB" className="space-y-4">
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        {/* Card 1: Hũ quỹ CLB */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Hũ quỹ CLB
              </p>
              <p
                className={`mt-1.5 truncate text-2xl font-bold tracking-tight ${
                  summary.clubBalance >= 0 ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                {formatVnd(summary.clubBalance)}
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Wallet className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-2.5 text-xs text-slate-500">Tổng số dư hiện tại của câu lạc bộ</p>
        </div>

        {/* Card 2: Quỹ còn thiếu tháng này */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Quỹ còn thiếu tháng này
              </p>
              <p
                className={`mt-1.5 truncate text-2xl font-bold tracking-tight ${
                  hasDeficit ? 'text-rose-600' : 'text-emerald-600'
                }`}
              >
                {formatVnd(deficitValue)}
              </p>
            </div>
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                hasDeficit ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'
              }`}
            >
              <TrendingDown className="h-5 w-5" />
            </span>
          </div>
          <p className="mt-2.5 text-xs text-slate-500">
            {formatDisplayMonth(summary.month)}: đã thu {formatVnd(summary.monthlyCollected)} /{' '}
            {formatVnd(summary.monthlyTarget)}
          </p>
        </div>

        {/* Card 3: Tiến độ nộp quỹ */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Tiến độ nộp quỹ
              </p>
              <p className="mt-1.5 truncate text-2xl font-bold tracking-tight text-slate-900">
                {summary.paidCount}/{summary.totalActiveMembers}{' '}
                <span className="text-base font-semibold text-slate-600">thành viên</span>
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <Users className="h-5 w-5" />
            </span>
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Hoàn thành {progressPercent}%</span>
              <span>Chưa nộp: {summary.unpaidCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons: Thêm quỹ & Rút quỹ (treasurer & admin only) */}
      {canWrite ? (
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenDeposit}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99]"
          >
            <ArrowUpCircle className="h-4 w-4" />
            <span>Thêm quỹ</span>
          </button>

          <button
            type="button"
            onClick={onOpenWithdraw}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 active:scale-[0.99]"
          >
            <ArrowDownCircle className="h-4 w-4" />
            <span>Rút quỹ</span>
          </button>

          {isAdmin ? (
            <button
              type="button"
              onClick={onOpenAdjust}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800 shadow-sm transition hover:bg-amber-100 active:scale-[0.99]"
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Điều chỉnh số dư</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
};

export default FundSummaryCards;
