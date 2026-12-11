import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Calendar,
  Clock,
  FileText,
  Pencil,
  SlidersHorizontal,
  Trash2,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  FundAddTransactionRequest,
  FundTransaction,
  FundUpdateTransactionRequest,
  TransactionType,
  UserRole,
} from '../../types';
import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatDisplayMonth,
  formatSignedVnd,
  getMonthFromDate,
  getTodayIsoDate,
  isValidIsoDate,
  isValidMonth,
} from '../../utils/format';
import { getTransactionTypeMeta } from './fundHelpers';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({ title, subtitle, onClose, children }) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:max-w-lg sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 sm:text-lg">{title}</h3>
            {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* Add Transaction Modal (Deposit / Withdraw / Admin Adjust)                   */
/* -------------------------------------------------------------------------- */

export interface AddTransactionModalProps {
  mode: 'deposit' | 'withdraw' | 'admin_adjust';
  role: UserRole;
  defaultMonth: string;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: FundAddTransactionRequest) => Promise<void>;
}

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  mode,
  role,
  defaultMonth,
  submitting,
  onClose,
  onSubmit,
}) => {
  const [amountInput, setAmountInput] = useState('');
  const [actorName, setActorName] = useState('');
  const [reason, setReason] = useState('');
  const [date, setDate] = useState(getTodayIsoDate());
  const [formError, setFormError] = useState<string | null>(null);

  const isTreasurer = role === 'treasurer';
  const isAdjust = mode === 'admin_adjust';

  const modalConfig = {
    deposit: {
      title: 'Thêm quỹ CLB',
      subtitle: 'Ghi nhận tiền tài trợ hoặc nguồn thu ngoài quỹ tháng',
      actorLabel: 'Người tài trợ / Người nộp',
      actorPlaceholder: 'VD: Cựu thành viên K24, Phụ huynh...',
      reasonPlaceholder: 'VD: Tài trợ giải đấu giao hữu...',
      submitLabel: 'Xác nhận thêm quỹ',
      submitClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      Icon: ArrowUpCircle,
    },
    withdraw: {
      title: 'Rút quỹ CLB',
      subtitle: 'Ghi nhận khoản chi từ hũ quỹ câu lạc bộ',
      actorLabel: 'Người nhận / Người liên quan',
      actorPlaceholder: 'VD: Trần Bảo Ngọc, Cửa hàng văn phòng phẩm...',
      reasonPlaceholder: 'VD: Mua nước uống và đạo cụ sinh hoạt...',
      submitLabel: 'Xác nhận rút quỹ',
      submitClass: 'bg-rose-600 hover:bg-rose-700 text-white',
      Icon: ArrowDownCircle,
    },
    admin_adjust: {
      title: 'Điều chỉnh số dư trực tiếp',
      subtitle: 'Chỉ Admin: nhập số dương (+) để tăng hoặc số âm (-) để giảm hũ quỹ',
      actorLabel: 'Người thực hiện / Liên quan',
      actorPlaceholder: 'Tùy chọn (mặc định tên tài khoản Admin)',
      reasonPlaceholder: 'Lý do điều chỉnh (không bắt buộc với Admin)',
      submitLabel: 'Lưu điều chỉnh',
      submitClass: 'bg-amber-600 hover:bg-amber-700 text-white',
      Icon: SlidersHorizontal,
    },
  }[mode];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedAmount = Number(amountInput);
    if (!Number.isFinite(parsedAmount) || Math.round(parsedAmount) === 0) {
      setFormError('Vui lòng nhập số tiền hợp lệ khác 0.');
      return;
    }

    if (!isAdjust && parsedAmount <= 0) {
      setFormError(
        mode === 'deposit'
          ? 'Số tiền thêm quỹ phải lớn hơn 0.'
          : 'Số tiền rút quỹ phải lớn hơn 0.',
      );
      return;
    }

    if (!isValidIsoDate(date)) {
      setFormError('Vui lòng chọn ngày hợp lệ (YYYY-MM-DD).');
      return;
    }

    const cleanActor = actorName.trim();
    const cleanReason = reason.trim();

    if (isTreasurer && !cleanActor) {
      setFormError(
        mode === 'deposit'
          ? 'Vui lòng nhập tên người tài trợ / người nộp.'
          : 'Vui lòng nhập tên người nhận / người liên quan.',
      );
      return;
    }

    if (isTreasurer && !cleanReason) {
      setFormError('Thủ quỹ bắt buộc phải nhập lý do giao dịch.');
      return;
    }

    const txMonth = getMonthFromDate(date) || defaultMonth;
    await onSubmit({
      type: mode,
      amount: Math.round(parsedAmount),
      actorName: cleanActor || undefined,
      reason: cleanReason || undefined,
      date,
      month: isValidMonth(txMonth) ? txMonth : defaultMonth,
    });
  };

  return (
    <ModalShell title={modalConfig.title} subtitle={modalConfig.subtitle} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
          >
            {formError}
          </div>
        ) : null}

        <div>
          <label
            htmlFor="fund-tx-amount"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            {isAdjust ? 'Số tiền điều chỉnh (VNĐ, + hoặc -)' : 'Số tiền (VNĐ)'}{' '}
            <span className="text-rose-500">*</span>
          </label>
          <input
            id="fund-tx-amount"
            type="number"
            step="1000"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            placeholder={isAdjust ? 'VD: 50000 hoặc -50000' : 'VD: 100000'}
            required
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="fund-tx-actor"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            {modalConfig.actorLabel}{' '}
            {isTreasurer ? (
              <span className="text-rose-500">*</span>
            ) : (
              <span className="text-xs font-normal text-slate-400">(Tùy chọn)</span>
            )}
          </label>
          <input
            id="fund-tx-actor"
            type="text"
            value={actorName}
            onChange={(e) => setActorName(e.target.value)}
            placeholder={modalConfig.actorPlaceholder}
            required={isTreasurer}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
          {mode === 'deposit' ? (
            <p className="mt-1 text-xs text-slate-500">
              Có thể nhập tự do tên người ngoài CLB (không cần có trong danh sách thành viên).
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="fund-tx-reason"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            Lý do{' '}
            {isTreasurer ? (
              <span className="text-rose-500">*</span>
            ) : (
              <span className="text-xs font-normal text-slate-400">(Tùy chọn cho Admin)</span>
            )}
          </label>
          <textarea
            id="fund-tx-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={modalConfig.reasonPlaceholder}
            required={isTreasurer}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="fund-tx-date"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            Ngày giao dịch <span className="text-rose-500">*</span>
          </label>
          <input
            id="fund-tx-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60 ${modalConfig.submitClass}`}
          >
            <modalConfig.Icon className="h-4 w-4" />
            <span>{submitting ? 'Đang lưu...' : modalConfig.submitLabel}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Transaction Detail Modal (All Roles)                                       */
/* -------------------------------------------------------------------------- */

export interface TransactionDetailModalProps {
  transaction: FundTransaction;
  onClose: () => void;
}

export const TransactionDetailModal: React.FC<TransactionDetailModalProps> = ({
  transaction,
  onClose,
}) => {
  const meta = getTransactionTypeMeta(transaction.type);
  const isPositive = transaction.amount >= 0;

  return (
    <ModalShell
      title="Chi tiết giao dịch quỹ"
      subtitle={`Mã giao dịch: ${transaction.id}`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
          >
            {meta.label}
          </span>
          <span
            className={`text-xl font-bold tabular-nums ${
              isPositive ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {formatSignedVnd(transaction.amount)}
          </span>
        </div>

        <dl className="space-y-3 text-sm">
          <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white p-3">
            <User className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1">
              <dt className="text-xs font-medium text-slate-500">{meta.actorLabel}</dt>
              <dd className="mt-0.5 font-semibold text-slate-900">
                {transaction.actorName || 'Không rõ'}
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white p-3">
            <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
            <div className="min-w-0 flex-1">
              <dt className="text-xs font-medium text-slate-500">Lý do</dt>
              <dd className="mt-0.5 whitespace-pre-wrap break-words text-slate-900">
                {transaction.reason ? (
                  transaction.reason
                ) : (
                  <span className="italic text-slate-400">Không có lý do</span>
                )}
              </dd>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white p-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <dt className="text-xs font-medium text-slate-500">Ngày nộp / rút</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {formatDisplayDate(transaction.date)}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white p-3">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <dt className="text-xs font-medium text-slate-500">Tháng áp dụng</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {formatDisplayMonth(transaction.month)}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white p-3">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <dt className="text-xs font-medium text-slate-500">Người ghi nhận</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {transaction.createdBy || 'Hệ thống'}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl border border-slate-100 bg-white p-3">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="min-w-0 flex-1">
                <dt className="text-xs font-medium text-slate-500">Thời gian tạo</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {transaction.createdAt ? formatDisplayDateTime(transaction.createdAt) : '—'}
                </dd>
              </div>
            </div>
          </div>
        </dl>

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Đóng
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Admin Edit Transaction Modal                                               */
/* -------------------------------------------------------------------------- */

export interface EditTransactionModalProps {
  transaction: FundTransaction;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: FundUpdateTransactionRequest) => Promise<void>;
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  transaction,
  submitting,
  onClose,
  onSubmit,
}) => {
  const [type, setType] = useState<TransactionType>(transaction.type);
  const [amountInput, setAmountInput] = useState<string>(() =>
    transaction.type === 'admin_adjust'
      ? String(transaction.amount)
      : String(Math.abs(transaction.amount)),
  );
  const [actorName, setActorName] = useState(transaction.actorName);
  const [reason, setReason] = useState(transaction.reason);
  const [date, setDate] = useState(transaction.date);
  const [month, setMonth] = useState(transaction.month);
  const [formError, setFormError] = useState<string | null>(null);

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (isValidIsoDate(nextDate)) {
      setMonth(getMonthFromDate(nextDate));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsed = Number(amountInput);
    if (!Number.isFinite(parsed) || Math.round(parsed) === 0) {
      setFormError('Số tiền giao dịch phải khác 0.');
      return;
    }

    if ((type === 'deposit' || type === 'monthly_fee' || type === 'withdraw') && parsed <= 0) {
      setFormError('Vui lòng nhập số tiền dương (> 0) cho loại giao dịch này.');
      return;
    }

    if (!isValidIsoDate(date)) {
      setFormError('Ngày giao dịch không hợp lệ.');
      return;
    }

    if (!isValidMonth(month)) {
      setFormError('Tháng áp dụng không hợp lệ.');
      return;
    }

    await onSubmit({
      id: transaction.id,
      type,
      amount: Math.round(parsed),
      actorName: actorName.trim(),
      reason: reason.trim(),
      date,
      month,
    });
  };

  return (
    <ModalShell
      title="Sửa giao dịch quỹ"
      subtitle={`Chỉ Admin • Mã: ${transaction.id}`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {formError ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
          >
            {formError}
          </div>
        ) : null}

        <div>
          <label
            htmlFor="edit-tx-type"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            Loại giao dịch
          </label>
          <select
            id="edit-tx-type"
            value={type}
            onChange={(e) => setType(e.target.value as TransactionType)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="monthly_fee">Nộp quỹ</option>
            <option value="deposit">Thêm quỹ</option>
            <option value="withdraw">Rút quỹ</option>
            <option value="admin_adjust">Điều chỉnh</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="edit-tx-amount"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            {type === 'admin_adjust'
              ? 'Số tiền điều chỉnh (VNĐ, + hoặc -)'
              : type === 'withdraw'
                ? 'Số tiền rút (VNĐ, > 0)'
                : 'Số tiền thu (VNĐ, > 0)'}
          </label>
          <input
            id="edit-tx-amount"
            type="number"
            step="1000"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            required
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="edit-tx-actor"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            Người nộp / Người tài trợ / Người rút
          </label>
          <input
            id="edit-tx-actor"
            type="text"
            value={actorName}
            onChange={(e) => setActorName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div>
          <label
            htmlFor="edit-tx-reason"
            className="mb-1.5 block text-sm font-semibold text-slate-700"
          >
            Lý do <span className="text-xs font-normal text-slate-400">(Tùy chọn)</span>
          </label>
          <textarea
            id="edit-tx-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-tx-date"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Ngày giao dịch
            </label>
            <input
              id="edit-tx-date"
              type="date"
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <div>
            <label
              htmlFor="edit-tx-month"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              Tháng áp dụng
            </label>
            <input
              id="edit-tx-month"
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <Pencil className="h-4 w-4" />
            <span>{submitting ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
};

/* -------------------------------------------------------------------------- */
/* Admin Delete Transaction Confirm Modal                                     */
/* -------------------------------------------------------------------------- */

export interface DeleteTransactionConfirmModalProps {
  transaction: FundTransaction;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (tx: FundTransaction) => Promise<void>;
}

export const DeleteTransactionConfirmModal: React.FC<DeleteTransactionConfirmModalProps> = ({
  transaction,
  submitting,
  onClose,
  onConfirm,
}) => {
  const meta = getTransactionTypeMeta(transaction.type);

  return (
    <ModalShell title="Xác nhận xóa giao dịch" onClose={onClose}>
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-rose-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div className="text-sm">
            <p className="font-semibold">
              Bạn có chắc chắn muốn xóa giao dịch {meta.label} của{' '}
              <span className="underline">{transaction.actorName || 'Không rõ'}</span> (
              {formatSignedVnd(transaction.amount)})?
            </p>
            {transaction.type === 'monthly_fee' ? (
              <p className="mt-1 text-xs text-rose-700">
                Lưu ý: Giao dịch này gắn với khoản nộp quỹ tháng{' '}
                {formatDisplayMonth(transaction.month)}. Khi xóa, trạng thái nộp quỹ của thành
                viên sẽ chuyển lại thành &quot;Chưa nộp&quot;.
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void onConfirm(transaction)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
            <span>{submitting ? 'Đang xóa...' : 'Xác nhận xóa'}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
};
