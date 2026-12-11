import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, RefreshCw, Wallet } from 'lucide-react';
import { LoadingCard } from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import {
  AddTransactionModal,
  DeleteTransactionConfirmModal,
  EditTransactionModal,
  TransactionDetailModal,
} from '../components/fund/FundModals';
import { FundSummaryCards } from '../components/fund/FundSummaryCards';
import { FundTransactionTable } from '../components/fund/FundTransactionTable';
import { MonthlyFeeSection } from '../components/fund/MonthlyFeeSection';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import {
  FundAddTransactionRequest,
  FundGetOverviewResponse,
  FundTransaction,
  FundUpdateTransactionRequest,
  UserRole,
} from '../types';
import { getCurrentMonth, getTodayIsoDate, isValidMonth } from '../utils/format';

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export function FundPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const role: UserRole = user?.role ?? 'staff';

  const [month, setMonth] = useState<string>(() => getCurrentMonth());
  const [overview, setOverview] = useState<FundGetOverviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [submittingModal, setSubmittingModal] = useState<boolean>(false);

  const [addModalMode, setAddModalMode] = useState<'deposit' | 'withdraw' | 'admin_adjust' | null>(
    null,
  );
  const [detailTx, setDetailTx] = useState<FundTransaction | null>(null);
  const [editingTx, setEditingTx] = useState<FundTransaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<FundTransaction | null>(null);

  const requestIdRef = useRef(0);

  const fetchOverview = useCallback(
    async (targetMonth: string, options?: { silent?: boolean }) => {
      const safeMonth = isValidMonth(targetMonth) ? targetMonth : getCurrentMonth();
      const currentReqId = ++requestIdRef.current;

      if (options?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setLoadError(null);

      try {
        const data = await api.fund.getOverview({ month: safeMonth });
        if (requestIdRef.current !== currentReqId) return;
        setOverview(data);
      } catch (err) {
        if (requestIdRef.current !== currentReqId) return;
        const msg = getErrorMessage(err, 'Không thể tải dữ liệu quỹ CLB.');
        setLoadError(msg);
        showToast(msg, 'error');
      } finally {
        if (requestIdRef.current === currentReqId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (isValidMonth(month)) {
      void fetchOverview(month);
    }
  }, [month, fetchOverview]);

  const handleMonthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextMonth = e.target.value;
    setMonth(nextMonth);
  };

  const handleMarkPaid = async (memberId: string) => {
    if (role === 'staff') return;
    setBusyMemberId(memberId);
    try {
      const res = await api.fund.markMonthlyPaid({
        month,
        memberId,
        date: getTodayIsoDate(),
      });
      setOverview((prev) => {
        if (!prev) return prev;
        return {
          summary: res.summary,
          monthlyFees: prev.monthlyFees.map((f) => (f.memberId === memberId ? res.monthlyFee : f)),
          transactions: [res.transaction, ...prev.transactions],
        };
      });
      showToast(`Đã ghi nhận ${res.monthlyFee.memberName} nộp quỹ tháng.`, 'success');
      void fetchOverview(month, { silent: true });
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể ghi nhận nộp quỹ.'), 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleUnmarkPaid = async (memberId: string) => {
    if (role !== 'admin') return;
    setBusyMemberId(memberId);
    try {
      await api.fund.unmarkMonthlyPaid({ month, memberId });
      showToast('Đã hủy trạng thái nộp quỹ thành viên.', 'success');
      await fetchOverview(month, { silent: true });
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể hủy trạng thái nộp quỹ.'), 'error');
    } finally {
      setBusyMemberId(null);
    }
  };

  const handleAddTransaction = async (payload: FundAddTransactionRequest) => {
    if (role === 'staff') return;
    setSubmittingModal(true);
    try {
      const res = await api.fund.addTransaction(payload);
      setAddModalMode(null);
      const label =
        res.transaction.type === 'deposit'
          ? 'Đã thêm khoản vào quỹ CLB.'
          : res.transaction.type === 'withdraw'
            ? 'Đã ghi nhận rút quỹ CLB.'
            : 'Đã điều chỉnh số dư quỹ CLB.';
      showToast(label, 'success');
      await fetchOverview(month, { silent: true });
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể lưu giao dịch quỹ.'), 'error');
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleUpdateTransaction = async (payload: FundUpdateTransactionRequest) => {
    if (role !== 'admin') return;
    setSubmittingModal(true);
    try {
      await api.fund.updateTransaction(payload);
      setEditingTx(null);
      showToast('Đã cập nhật giao dịch quỹ.', 'success');
      await fetchOverview(month, { silent: true });
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể cập nhật giao dịch quỹ.'), 'error');
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleDeleteTransaction = async (tx: FundTransaction) => {
    if (role !== 'admin') return;
    setSubmittingModal(true);
    try {
      await api.fund.deleteTransaction({ id: tx.id });
      setDeletingTx(null);
      if (detailTx?.id === tx.id) {
        setDetailTx(null);
      }
      showToast('Đã xóa giao dịch quỹ.', 'success');
      await fetchOverview(month, { silent: true });
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể xóa giao dịch quỹ.'), 'error');
    } finally {
      setSubmittingModal(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Month Selector */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Wallet className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              Quỹ &amp; Nộp quỹ CLB
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Theo dõi hũ quỹ, tiền thiếu hàng tháng và lịch sử thu/chi câu lạc bộ.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="fund-month-selector"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 sm:text-sm"
          >
            <CalendarDays className="h-4 w-4 text-indigo-600" />
            <span>Tháng:</span>
          </label>
          <input
            id="fund-month-selector"
            type="month"
            value={month}
            onChange={handleMonthChange}
            aria-label="Chọn tháng xem quỹ"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          <button
            type="button"
            onClick={() => void fetchOverview(month, { silent: true })}
            disabled={loading || refreshing}
            aria-label="Tải lại dữ liệu quỹ"
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Content */}
      {loading && !overview ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            <LoadingCard rows={2} />
            <LoadingCard rows={2} />
            <LoadingCard rows={2} />
          </div>
          <LoadingCard rows={5} />
        </div>
      ) : loadError && !overview ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
          <p className="text-sm font-semibold text-rose-800">{loadError}</p>
          <button
            type="button"
            onClick={() => void fetchOverview(month)}
            className="mt-3 inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Thử lại</span>
          </button>
        </div>
      ) : overview ? (
        <>
          <FundSummaryCards
            summary={overview.summary}
            role={role}
            onOpenDeposit={() => setAddModalMode('deposit')}
            onOpenWithdraw={() => setAddModalMode('withdraw')}
            onOpenAdjust={() => setAddModalMode('admin_adjust')}
          />

          <MonthlyFeeSection
            month={month}
            monthlyFees={overview.monthlyFees}
            role={role}
            busyMemberId={busyMemberId}
            onMarkPaid={handleMarkPaid}
            onUnmarkPaid={handleUnmarkPaid}
          />

          <FundTransactionTable
            month={month}
            transactions={overview.transactions}
            role={role}
            onSelectTransaction={(tx) => setDetailTx(tx)}
            onEditTransaction={(tx) => {
              if (role === 'admin') setEditingTx(tx);
            }}
            onDeleteTransaction={(tx) => {
              if (role === 'admin') setDeletingTx(tx);
            }}
          />
        </>
      ) : null}

      {/* Modals */}
      {addModalMode && role !== 'staff' ? (
        <AddTransactionModal
          mode={addModalMode}
          role={role}
          defaultMonth={month}
          submitting={submittingModal}
          onClose={() => {
            if (!submittingModal) setAddModalMode(null);
          }}
          onSubmit={handleAddTransaction}
        />
      ) : null}

      {detailTx ? (
        <TransactionDetailModal transaction={detailTx} onClose={() => setDetailTx(null)} />
      ) : null}

      {editingTx && role === 'admin' ? (
        <EditTransactionModal
          transaction={editingTx}
          submitting={submittingModal}
          onClose={() => {
            if (!submittingModal) setEditingTx(null);
          }}
          onSubmit={handleUpdateTransaction}
        />
      ) : null}

      {deletingTx && role === 'admin' ? (
        <DeleteTransactionConfirmModal
          transaction={deletingTx}
          submitting={submittingModal}
          onClose={() => {
            if (!submittingModal) setDeletingTx(null);
          }}
          onConfirm={handleDeleteTransaction}
        />
      ) : null}
    </div>
  );
}

export default FundPage;
