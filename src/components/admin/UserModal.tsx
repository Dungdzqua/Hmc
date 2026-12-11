import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, KeyRound, Loader2, X } from 'lucide-react';
import { UserAccount, UserRole } from '../../types';

const ROLE_OPTIONS: Array<{ value: UserRole; label: string; desc: string }> = [
  {
    value: 'staff',
    label: 'Điểm danh (Staff)',
    desc: 'Điểm danh theo ngày, xem tổng kết vắng/muộn và xem quỹ CLB (chỉ đọc).',
  },
  {
    value: 'treasurer',
    label: 'Thủ quỹ (Treasurer)',
    desc: 'Tích nộp quỹ tháng, thêm/rút quỹ (bắt buộc lý do) và điểm danh.',
  },
  {
    value: 'admin',
    label: 'Quản trị viên (Admin)',
    desc: 'Toàn quyền quản lý thành viên, tài khoản, điểm danh và chỉnh sửa quỹ trực tiếp.',
  },
];

export interface UserFormValues {
  username: string;
  displayName: string;
  role: UserRole;
  password?: string;
  active: boolean;
}

export interface UserFormModalProps {
  open: boolean;
  account: UserAccount | null;
  isSelf: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (values: UserFormValues) => Promise<void>;
}

/**
 * Modal for creating a user account or editing display name, role, active state, and optional password.
 */
export const UserFormModal: React.FC<UserFormModalProps> = ({
  open,
  account,
  isSelf,
  submitting,
  onClose,
  onSubmit,
}) => {
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('staff');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [active, setActive] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (account) {
      setUsername(account.username);
      setDisplayName(account.displayName);
      setRole(account.role);
      setActive(account.active);
      setPassword('');
    } else {
      setUsername('');
      setDisplayName('');
      setRole('staff');
      setActive(true);
      setPassword('');
    }
    setShowPassword(false);
    setError('');
  }, [open, account]);

  if (!open) return null;

  const isEditing = Boolean(account);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim();
    const cleanDisplayName = displayName.trim();
    const cleanPassword = password.trim();

    if (!isEditing) {
      if (!cleanUsername || !/^[a-zA-Z0-9_.-]{2,40}$/.test(cleanUsername)) {
        setError('Tên đăng nhập dài 2–40 ký tự, chỉ gồm chữ cái, số, _, ., -');
        return;
      }
      if (!cleanPassword || cleanPassword.length < 4) {
        setError('Vui lòng nhập mật khẩu (tối thiểu 4 ký tự)');
        return;
      }
    } else if (cleanPassword && cleanPassword.length < 4) {
      setError('Mật khẩu mới phải có ít nhất 4 ký tự');
      return;
    }

    if (!cleanDisplayName) {
      setError('Vui lòng nhập tên hiển thị');
      return;
    }

    setError('');
    await onSubmit({
      username: cleanUsername,
      displayName: cleanDisplayName,
      role,
      password: cleanPassword || undefined,
      active,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 id="user-modal-title" className="text-base font-bold text-slate-900">
              {isEditing ? `Sửa tài khoản @${account?.username}` : 'Thêm tài khoản đăng nhập'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Cấp quyền Admin, Thủ quỹ hoặc Nhân sự điểm danh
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
            <label htmlFor="user-username" className="block text-sm font-semibold text-slate-700">
              Tên đăng nhập <span className="text-rose-500">*</span>
            </label>
            <input
              id="user-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="VD: thuquy_lan"
              disabled={isEditing || submitting}
              autoFocus={!isEditing}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div>
            <label htmlFor="user-displayname" className="block text-sm font-semibold text-slate-700">
              Tên hiển thị <span className="text-rose-500">*</span>
            </label>
            <input
              id="user-displayname"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="VD: Trần Thị Lan (Thủ quỹ)"
              disabled={submitting}
              autoFocus={isEditing}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
            />
          </div>

          <div>
            <label htmlFor="user-role" className="block text-sm font-semibold text-slate-700">
              Vai trò <span className="text-rose-500">*</span>
            </label>
            <select
              id="user-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              disabled={submitting}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
            >
              {ROLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-xs text-slate-500">
              {ROLE_OPTIONS.find((opt) => opt.value === role)?.desc}
            </p>
          </div>

          <div>
            <label htmlFor="user-password" className="block text-sm font-semibold text-slate-700">
              {isEditing ? 'Mật khẩu mới (để trống nếu giữ nguyên)' : 'Mật khẩu'}{' '}
              {!isEditing ? <span className="text-rose-500">*</span> : null}
            </label>
            <div className="relative mt-1.5">
              <input
                id="user-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isEditing ? 'Nhập nếu muốn đổi mật khẩu...' : 'Tối thiểu 4 ký tự'}
                disabled={submitting}
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <label
            className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
              isSelf
                ? 'cursor-not-allowed border-slate-200 bg-slate-100/80 opacity-75'
                : 'cursor-pointer border-slate-200 bg-slate-50/70'
            }`}
          >
            <div>
              <div className="text-sm font-semibold text-slate-800">Tài khoản đang hoạt động</div>
              <div className="text-xs text-slate-500">
                {isSelf
                  ? 'Không thể tự khóa tài khoản đang đăng nhập'
                  : 'Tắt để khóa quyền đăng nhập của tài khoản này'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              disabled={submitting || isSelf}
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
              <span>{isEditing ? 'Cập nhật tài khoản' : 'Tạo tài khoản'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export interface ResetPasswordModalProps {
  account: UserAccount | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (newPassword: string) => Promise<void>;
}

/**
 * Dedicated quick modal to reset a user's password.
 */
export const ResetPasswordModal: React.FC<ResetPasswordModalProps> = ({
  account,
  submitting,
  onClose,
  onConfirm,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (account) {
      setNewPassword('');
      setShowPassword(false);
      setError('');
    }
  }, [account]);

  if (!account) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPassword.trim();
    if (!trimmed || trimmed.length < 4) {
      setError('Mật khẩu mới phải có ít nhất 4 ký tự');
      return;
    }
    setError('');
    await onConfirm(trimmed);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-pw-title"
    >
      <div className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h3 id="reset-pw-title" className="text-base font-bold text-slate-900">
                Đặt lại mật khẩu
              </h3>
              <p className="text-xs text-slate-500">
                Tài khoản: <span className="font-semibold text-slate-700">@{account.username}</span>
              </p>
            </div>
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
            <label htmlFor="reset-new-pw" className="block text-sm font-semibold text-slate-700">
              Mật khẩu mới <span className="text-rose-500">*</span>
            </label>
            <div className="relative mt-1.5">
              <input
                id="reset-new-pw"
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập mật khẩu mới (tối thiểu 4 ký tự)"
                disabled={submitting}
                autoFocus
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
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
              className="inline-flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-700 disabled:opacity-60"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Lưu mật khẩu mới</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export interface UserDeleteModalProps {
  account: UserAccount | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

/**
 * Confirmation modal before deleting a user account.
 */
export const UserDeleteModal: React.FC<UserDeleteModalProps> = ({
  account,
  submitting,
  onClose,
  onConfirm,
}) => {
  if (!account) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-delete-title"
    >
      <div className="w-full max-w-md rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="user-delete-title" className="text-base font-bold text-slate-900">
              Xóa tài khoản đăng nhập
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Bạn chắc chắn muốn xóa vĩnh viễn tài khoản{' '}
              <span className="font-semibold text-slate-900">@{account.username}</span> (
              {account.displayName})?
            </p>
          </div>
        </div>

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
            onClick={() => void onConfirm()}
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>Xóa tài khoản</span>
          </button>
        </div>
      </div>
    </div>
  );
};
