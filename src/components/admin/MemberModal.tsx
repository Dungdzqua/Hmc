import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { Member } from '../../types';

const SUGGESTED_POSITIONS = ['Thành viên', 'Chủ nhiệm', 'Phó chủ nhiệm', 'Thủ quỹ', 'Thư ký'];

export interface MemberFormValues {
  fullName: string;
  className: string;
  position: string;
  active: boolean;
}

export interface MemberFormModalProps {
  open: boolean;
  member: Member | null;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (values: MemberFormValues) => Promise<void>;
}

/**
 * Modal for creating a new club member or editing an existing member directly (no reason required).
 */
export const MemberFormModal: React.FC<MemberFormModalProps> = ({
  open,
  member,
  submitting,
  onClose,
  onSubmit,
}) => {
  const [fullName, setFullName] = useState('');
  const [className, setClassName] = useState('');
  const [position, setPosition] = useState('Thành viên');
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (member) {
      setFullName(member.fullName);
      setClassName(member.className);
      setPosition(member.position);
      setActive(member.active);
    } else {
      setFullName('');
      setClassName('');
      setPosition('Thành viên');
      setActive(true);
    }
    setError('');
  }, [open, member]);

  if (!open) return null;

  const isEditing = Boolean(member);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = fullName.trim();
    const cleanClass = className.trim();
    const cleanPosition = position.trim();

    if (!cleanName) {
      setError('Vui lòng nhập họ tên thành viên');
      return;
    }
    if (!cleanClass) {
      setError('Vui lòng nhập lớp (VD: 11A1)');
      return;
    }
    if (!cleanPosition) {
      setError('Vui lòng nhập chức vụ');
      return;
    }

    setError('');
    await onSubmit({
      fullName: cleanName,
      className: cleanClass,
      position: cleanPosition,
      active,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-modal-title"
    >
      <div className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 id="member-modal-title" className="text-base font-bold text-slate-900">
              {isEditing ? `Chỉnh sửa thành viên (${member?.id})` : 'Thêm thành viên mới'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Đồng bộ trực tiếp với tab Members trên Google Sheets
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {error ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
              {error}
            </div>
          ) : null}

          <div>
            <label htmlFor="member-fullname" className="block text-sm font-semibold text-slate-700">
              Họ tên <span className="text-rose-500">*</span>
            </label>
            <input
              id="member-fullname"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="VD: Nguyễn Văn An"
              disabled={submitting}
              autoFocus
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="member-class" className="block text-sm font-semibold text-slate-700">
                Lớp <span className="text-rose-500">*</span>
              </label>
              <input
                id="member-class"
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="VD: 11A1"
                disabled={submitting}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label
                htmlFor="member-position"
                className="block text-sm font-semibold text-slate-700"
              >
                Chức vụ <span className="text-rose-500">*</span>
              </label>
              <input
                id="member-position"
                type="text"
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                placeholder="VD: Thành viên"
                disabled={submitting}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_POSITIONS.map((item) => (
              <button
                key={item}
                type="button"
                disabled={submitting}
                onClick={() => setPosition(item)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  position.trim() === item
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div>
              <div className="text-sm font-semibold text-slate-800">Đang hoạt động</div>
              <div className="text-xs text-slate-500">
                Thành viên hoạt động sẽ xuất hiện trong danh sách điểm danh &amp; đóng quỹ
              </div>
            </div>
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              disabled={submitting}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
          </label>

          <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{isEditing ? 'Lưu thay đổi' : 'Thêm thành viên'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export interface MemberDeleteModalProps {
  member: Member | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (hard: boolean) => Promise<void>;
}

/**
 * Confirmation modal for hiding (soft-delete) or permanently deleting a member.
 */
export const MemberDeleteModal: React.FC<MemberDeleteModalProps> = ({
  member,
  submitting,
  onClose,
  onConfirm,
}) => {
  const [hardDelete, setHardDelete] = useState(false);

  useEffect(() => {
    if (member) {
      setHardDelete(!member.active);
    }
  }, [member]);

  if (!member) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-delete-title"
    >
      <div className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="member-delete-title" className="text-base font-bold text-slate-900">
              Xóa thành viên
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Bạn chắc chắn muốn xóa thành viên{' '}
              <span className="font-semibold text-slate-900">{member.fullName}</span> (
              {member.className})?
            </p>
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <input
            type="checkbox"
            checked={hardDelete}
            onChange={(e) => setHardDelete(e.target.checked)}
            disabled={submitting}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
          />
          <span className="text-xs leading-relaxed text-slate-600">
            <span className="block font-semibold text-slate-800">
              Xóa vĩnh viễn dòng khỏi dữ liệu
            </span>
            Nếu bỏ chọn, thành viên chỉ chuyển sang trạng thái Ngừng hoạt động để giữ nguyên lịch sử
            điểm danh &amp; đóng quỹ cũ.
          </span>
        </label>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => void onConfirm(hardDelete)}
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>{hardDelete ? 'Xóa vĩnh viễn' : 'Ẩn thành viên'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
