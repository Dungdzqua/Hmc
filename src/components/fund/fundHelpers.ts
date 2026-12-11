import { TransactionType } from '../../types';

export const TRANSACTION_TYPE_META: Record<
  TransactionType,
  {
    label: string;
    badgeClass: string;
    actorLabel: string;
  }
> = {
  monthly_fee: {
    label: 'Nộp quỹ',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    actorLabel: 'Thành viên nộp',
  },
  deposit: {
    label: 'Thêm quỹ',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
    actorLabel: 'Người tài trợ / Người nộp',
  },
  withdraw: {
    label: 'Rút quỹ',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700',
    actorLabel: 'Người nhận / Liên quan',
  },
  admin_adjust: {
    label: 'Điều chỉnh',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    actorLabel: 'Người thực hiện / Liên quan',
  },
};

export function getTransactionTypeMeta(type: TransactionType) {
  return TRANSACTION_TYPE_META[type] ?? TRANSACTION_TYPE_META.deposit;
}
