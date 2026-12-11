import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  KeyRound,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import { ConnectionStatusCard } from '../components/admin/ConnectionStatusCard';
import {
  MemberDeleteModal,
  MemberFormModal,
  MemberFormValues,
} from '../components/admin/MemberModal';
import {
  ResetPasswordModal,
  UserDeleteModal,
  UserFormModal,
  UserFormValues,
} from '../components/admin/UserModal';
import { LoadingCard } from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { Member, UserAccount, UserRole } from '../types';
import { matchesVietnameseSearch } from '../utils/format';

const ROLE_META: Record<UserRole, { label: string; badgeClass: string }> = {
  admin: {
    label: 'Quản trị viên',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
  },
  treasurer: {
    label: 'Thủ quỹ',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  staff: {
    label: 'Điểm danh',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
};

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function AdminPage(): React.ReactElement {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  // Data state
  const [members, setMembers] = useState<Member[]>([]);
  const [accounts, setAccounts] = useState<UserAccount[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string>('');

  // Member filters
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [memberClassFilter, setMemberClassFilter] = useState<string>('all');

  // User filters
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | UserRole>('all');

  // Member modals state
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [deletingMember, setDeletingMember] = useState<Member | null>(null);
  const [memberSubmitting, setMemberSubmitting] = useState(false);

  // User modals state
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<UserAccount | null>(null);
  const [resettingAccount, setResettingAccount] = useState<UserAccount | null>(null);
  const [deletingAccount, setDeletingAccount] = useState<UserAccount | null>(null);
  const [userSubmitting, setUserSubmitting] = useState(false);
  const [busyUsername, setBusyUsername] = useState<string | null>(null);

  const loadAdminData = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoadingData(true);
      }
      setLoadError('');

      try {
        const [membersRes, usersRes] = await Promise.all([
          api.members.list({ includeInactive: true }),
          api.users.list(),
        ]);
        setMembers(membersRes.members);
        setAccounts(usersRes.users);
      } catch (err) {
        const msg = getErrorMessage(err, 'Không thể tải dữ liệu quản trị');
        setLoadError(msg);
        showToast(msg, 'error');
      } finally {
        setLoadingData(false);
        setRefreshing(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (user?.role === 'admin') {
      void loadAdminData(false);
    }
  }, [user?.role, loadAdminData]);

  // Derived member lists & stats
  const uniqueClasses = useMemo(() => {
    const set = new Set<string>();
    for (const m of members) {
      if (m.className) set.add(m.className);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [members]);

  const activeMemberCount = useMemo(
    () => members.filter((m) => m.active).length,
    [members],
  );

  const filteredMembers = useMemo(() => {
    return members.filter((member) => {
      if (memberStatusFilter === 'active' && !member.active) return false;
      if (memberStatusFilter === 'inactive' && member.active) return false;
      if (memberClassFilter !== 'all' && member.className !== memberClassFilter) return false;
      if (!memberSearch.trim()) return true;
      const haystack = `${member.fullName} ${member.className} ${member.position} ${member.id}`;
      return matchesVietnameseSearch(haystack, memberSearch);
    });
  }, [members, memberStatusFilter, memberClassFilter, memberSearch]);

  const filteredAccounts = useMemo(() => {
    return accounts.filter((account) => {
      if (userRoleFilter !== 'all' && account.role !== userRoleFilter) return false;
      if (!userSearch.trim()) return true;
      const haystack = `${account.username} ${account.displayName}`;
      return matchesVietnameseSearch(haystack, userSearch);
    });
  }, [accounts, userRoleFilter, userSearch]);

  // Guard: wait for auth check or redirect non-admin
  if (authLoading) {
    return (
      <div className="space-y-4">
        <LoadingCard rows={3} />
        <LoadingCard rows={4} />
      </div>
    );
  }

  if (user?.role !== 'admin') {
    return <Navigate to="/attendance" replace />;
  }

  // Member handlers
  const openAddMemberModal = () => {
    setEditingMember(null);
    setMemberModalOpen(true);
  };

  const openEditMemberModal = (member: Member) => {
    setEditingMember(member);
    setMemberModalOpen(true);
  };

  const handleSaveMember = async (values: MemberFormValues) => {
    setMemberSubmitting(true);
    try {
      const { member: saved } = await api.members.save({
        id: editingMember?.id,
        fullName: values.fullName,
        className: values.className,
        position: values.position,
        active: values.active,
      });

      setMembers((prev) => {
        const exists = prev.some((m) => m.id === saved.id);
        if (exists) {
          return prev.map((m) => (m.id === saved.id ? saved : m));
        }
        return [...prev, saved];
      });

      setMemberModalOpen(false);
      setEditingMember(null);
      showToast(
        editingMember
          ? `Đã cập nhật thành viên ${saved.fullName}`
          : `Đã thêm thành viên ${saved.fullName}`,
        'success',
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể lưu thông tin thành viên'), 'error');
    } finally {
      setMemberSubmitting(false);
    }
  };

  const handleRestoreMember = async (member: Member) => {
    try {
      const { member: saved } = await api.members.save({
        id: member.id,
        fullName: member.fullName,
        className: member.className,
        position: member.position,
        active: true,
      });
      setMembers((prev) => prev.map((m) => (m.id === saved.id ? saved : m)));
      showToast(`Đã kích hoạt lại thành viên ${saved.fullName}`, 'success');
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể kích hoạt lại thành viên'), 'error');
    }
  };

  const handleDeleteMember = async (hard: boolean) => {
    if (!deletingMember) return;
    setMemberSubmitting(true);
    try {
      await api.members.delete({ id: deletingMember.id, hard });
      if (hard) {
        setMembers((prev) => prev.filter((m) => m.id !== deletingMember.id));
        showToast(`Đã xóa vĩnh viễn thành viên ${deletingMember.fullName}`, 'success');
      } else {
        setMembers((prev) =>
          prev.map((m) => (m.id === deletingMember.id ? { ...m, active: false } : m)),
        );
        showToast(`Đã ẩn thành viên ${deletingMember.fullName}`, 'success');
      }
      setDeletingMember(null);
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể xóa thành viên'), 'error');
    } finally {
      setMemberSubmitting(false);
    }
  };

  // User handlers
  const openAddUserModal = () => {
    setEditingAccount(null);
    setUserModalOpen(true);
  };

  const openEditUserModal = (account: UserAccount) => {
    setEditingAccount(account);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (values: UserFormValues) => {
    setUserSubmitting(true);
    try {
      const { user: saved } = await api.users.save({
        username: values.username,
        displayName: values.displayName,
        role: values.role,
        password: values.password,
        active: values.active,
      });

      setAccounts((prev) => {
        const idx = prev.findIndex((u) => u.username === saved.username);
        if (idx >= 0) {
          return prev.map((u) => (u.username === saved.username ? saved : u));
        }
        return [...prev, saved];
      });

      setUserModalOpen(false);
      setEditingAccount(null);
      showToast(
        editingAccount
          ? `Đã cập nhật tài khoản @${saved.username}`
          : `Đã tạo tài khoản @${saved.username}`,
        'success',
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể lưu tài khoản'), 'error');
    } finally {
      setUserSubmitting(false);
    }
  };

  const handleQuickRoleChange = async (account: UserAccount, nextRole: UserRole) => {
    if (account.role === nextRole) return;
    setBusyUsername(account.username);
    try {
      const { user: saved } = await api.users.save({
        username: account.username,
        displayName: account.displayName,
        role: nextRole,
        active: account.active,
      });
      setAccounts((prev) => prev.map((u) => (u.username === saved.username ? saved : u)));
      showToast(
        `Đã đổi vai trò @${saved.username} thành ${ROLE_META[saved.role].label}`,
        'success',
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể đổi vai trò tài khoản'), 'error');
    } finally {
      setBusyUsername(null);
    }
  };

  const handleToggleUserActive = async (account: UserAccount) => {
    const nextActive = !account.active;
    setBusyUsername(account.username);
    try {
      const { user: saved } = await api.users.save({
        username: account.username,
        displayName: account.displayName,
        role: account.role,
        active: nextActive,
      });
      setAccounts((prev) => prev.map((u) => (u.username === saved.username ? saved : u)));
      showToast(
        nextActive
          ? `Đã mở khóa tài khoản @${saved.username}`
          : `Đã khóa tài khoản @${saved.username}`,
        'success',
      );
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể cập nhật trạng thái tài khoản'), 'error');
    } finally {
      setBusyUsername(null);
    }
  };

  const handleResetPassword = async (newPassword: string) => {
    if (!resettingAccount) return;
    setUserSubmitting(true);
    try {
      await api.users.save({
        username: resettingAccount.username,
        displayName: resettingAccount.displayName,
        role: resettingAccount.role,
        active: resettingAccount.active,
        password: newPassword,
      });
      showToast(`Đã đặt lại mật khẩu cho @${resettingAccount.username}`, 'success');
      setResettingAccount(null);
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể đặt lại mật khẩu'), 'error');
    } finally {
      setUserSubmitting(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingAccount) return;
    setUserSubmitting(true);
    try {
      await api.users.delete({ username: deletingAccount.username });
      setAccounts((prev) => prev.filter((u) => u.username !== deletingAccount.username));
      showToast(`Đã xóa tài khoản @${deletingAccount.username}`, 'success');
      setDeletingAccount(null);
    } catch (err) {
      showToast(getErrorMessage(err, 'Không thể xóa tài khoản'), 'error');
    } finally {
      setUserSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Quản trị Hệ thống
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              Quản lý thành viên CLB, tài khoản phân quyền và cấu hình kết nối Google Sheets
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadAdminData(true)}
          disabled={refreshing || loadingData}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Làm mới dữ liệu</span>
        </button>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Thành viên hoạt động
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-indigo-700">{activeMemberCount}</span>
            <span className="text-xs text-slate-500">/ {members.length} tổng hồ sơ</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Tài khoản đăng nhập
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700">
              {accounts.filter((a) => a.active).length}
            </span>
            <span className="text-xs text-slate-500">/ {accounts.length} tài khoản</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Số lớp tham gia
          </div>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">{uniqueClasses.length}</span>
            <span className="text-xs text-slate-500">lớp có thành viên</span>
          </div>
        </div>
      </div>

      {loadError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {loadError}
        </div>
      ) : null}

      {loadingData ? (
        <div className="space-y-4">
          <LoadingCard rows={5} />
          <LoadingCard rows={4} />
        </div>
      ) : (
        <>
          {/* Section 1: Quản lý Thành viên (Members) */}
          <section
            aria-labelledby="admin-members-heading"
            className="rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Users className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="admin-members-heading" className="text-base font-bold text-slate-900">
                    Quản lý Thành viên ({filteredMembers.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Thêm, sửa, ẩn hoặc xóa trực tiếp không cần khai báo lý do
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={openAddMemberModal}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                <span>Thêm thành viên</span>
              </button>
            </div>

            {/* Member Search & Filters */}
            <div className="grid grid-cols-1 gap-2.5 border-b border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-12 sm:px-5">
              <div className="relative sm:col-span-6">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Tìm theo họ tên, lớp, chức vụ, mã..."
                  aria-label="Tìm kiếm thành viên"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="sm:col-span-3">
                <select
                  value={memberClassFilter}
                  onChange={(e) => setMemberClassFilter(e.target.value)}
                  aria-label="Lọc theo lớp"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="all">Tất cả lớp</option>
                  {uniqueClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Lớp {cls}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-3">
                <select
                  value={memberStatusFilter}
                  onChange={(e) =>
                    setMemberStatusFilter(e.target.value as 'all' | 'active' | 'inactive')
                  }
                  aria-label="Lọc theo trạng thái thành viên"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="active">Đang hoạt động</option>
                  <option value="inactive">Ngừng hoạt động</option>
                </select>
              </div>
            </div>

            {filteredMembers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Không tìm thấy thành viên nào phù hợp với bộ lọc hiện tại.
              </div>
            ) : (
              <>
                {/* Desktop / Tablet Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-5 py-3">Mã</th>
                        <th className="px-4 py-3">Họ tên</th>
                        <th className="px-4 py-3">Lớp</th>
                        <th className="px-4 py-3">Chức vụ</th>
                        <th className="px-4 py-3">Trạng thái</th>
                        <th className="px-5 py-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredMembers.map((member) => (
                        <tr key={member.id} className="transition hover:bg-slate-50/80">
                          <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold text-slate-500">
                            {member.id}
                          </td>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {member.fullName}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span className="inline-flex rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                              {member.className}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{member.position}</td>
                          <td className="whitespace-nowrap px-4 py-3">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                member.active
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-slate-100 text-slate-600'
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  member.active ? 'bg-emerald-500' : 'bg-slate-400'
                                }`}
                              />
                              {member.active ? 'Hoạt động' : 'Ngừng hoạt động'}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3 text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {!member.active ? (
                                <button
                                  type="button"
                                  onClick={() => void handleRestoreMember(member)}
                                  title="Kích hoạt lại"
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>Khôi phục</span>
                                </button>
                              ) : null}
                              <button
                                type="button"
                                onClick={() => openEditMemberModal(member)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                <span>Sửa</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingMember(member)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Xóa</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {filteredMembers.map((member) => (
                    <div key={member.id} className="space-y-2.5 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-400">
                              {member.id}
                            </span>
                            <span className="truncate text-sm font-bold text-slate-900">
                              {member.fullName}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                              Lớp {member.className}
                            </span>
                            <span>•</span>
                            <span>{member.position}</span>
                          </div>
                        </div>

                        <span
                          className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                            member.active
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-slate-100 text-slate-600'
                          }`}
                        >
                          {member.active ? 'Hoạt động' : 'Đã ẩn'}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {!member.active ? (
                          <button
                            type="button"
                            onClick={() => void handleRestoreMember(member)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Khôi phục</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => openEditMemberModal(member)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>Sửa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingMember(member)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Xóa</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>

          {/* Section 2: Quản lý Tài khoản (Users) */}
          <section
            aria-labelledby="admin-users-heading"
            className="rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <UserCog className="h-5 w-5" />
                </div>
                <div>
                  <h2 id="admin-users-heading" className="text-base font-bold text-slate-900">
                    Quản lý Tài khoản ({filteredAccounts.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Thêm tài khoản, đổi vai trò, đặt lại mật khẩu, khóa/mở khóa hoặc xóa
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={openAddUserModal}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <UserPlus className="h-4 w-4" />
                <span>Thêm tài khoản</span>
              </button>
            </div>

            {/* User Search & Role Filter */}
            <div className="grid grid-cols-1 gap-2.5 border-b border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-12 sm:px-5">
              <div className="relative sm:col-span-8">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Tìm theo tên đăng nhập hoặc tên hiển thị..."
                  aria-label="Tìm kiếm tài khoản"
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="sm:col-span-4">
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value as 'all' | UserRole)}
                  aria-label="Lọc theo vai trò tài khoản"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="all">Tất cả vai trò</option>
                  <option value="admin">Quản trị viên (Admin)</option>
                  <option value="treasurer">Thủ quỹ (Treasurer)</option>
                  <option value="staff">Điểm danh (Staff)</option>
                </select>
              </div>
            </div>

            {filteredAccounts.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Không tìm thấy tài khoản nào phù hợp.
              </div>
            ) : (
              <>
                {/* Desktop / Tablet Table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th className="px-5 py-3">Tài khoản</th>
                        <th className="px-4 py-3">Tên hiển thị</th>
                        <th className="px-4 py-3">Vai trò</th>
                        <th className="px-4 py-3">Trạng thái</th>
                        <th className="px-5 py-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredAccounts.map((account) => {
                        const isSelf = account.username === user.username;
                        const isBusy = busyUsername === account.username;
                        const roleInfo = ROLE_META[account.role];
                        return (
                          <tr key={account.username} className="transition hover:bg-slate-50/80">
                            <td className="whitespace-nowrap px-5 py-3">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-slate-800">
                                  @{account.username}
                                </span>
                                {isSelf ? (
                                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                    Bạn
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-semibold text-slate-900">
                              {account.displayName}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <select
                                value={account.role}
                                disabled={isBusy || isSelf}
                                aria-label={`Đổi vai trò của ${account.username}`}
                                onChange={(e) =>
                                  void handleQuickRoleChange(account, e.target.value as UserRole)
                                }
                                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold outline-none transition disabled:cursor-not-allowed disabled:opacity-70 ${roleInfo.badgeClass}`}
                              >
                                <option value="admin">Quản trị viên</option>
                                <option value="treasurer">Thủ quỹ</option>
                                <option value="staff">Điểm danh</option>
                              </select>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                                  account.active
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-rose-200 bg-rose-50 text-rose-700'
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    account.active ? 'bg-emerald-500' : 'bg-rose-500'
                                  }`}
                                />
                                {account.active ? 'Hoạt động' : 'Đã khóa'}
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3 text-right">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditUserModal(account)}
                                  disabled={isBusy}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span>Sửa</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setResettingAccount(account)}
                                  disabled={isBusy}
                                  title="Đặt lại mật khẩu"
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-amber-700 transition hover:border-amber-200 hover:bg-amber-50 disabled:opacity-50"
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                  <span>Đổi MK</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleToggleUserActive(account)}
                                  disabled={isBusy || isSelf}
                                  title={
                                    isSelf
                                      ? 'Không thể tự khóa tài khoản đang đăng nhập'
                                      : account.active
                                        ? 'Khóa tài khoản'
                                        : 'Mở khóa tài khoản'
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                                    account.active
                                      ? 'border-slate-200 bg-white text-slate-700 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-800'
                                      : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  }`}
                                >
                                  {account.active ? (
                                    <>
                                      <Lock className="h-3.5 w-3.5" />
                                      <span>Khóa</span>
                                    </>
                                  ) : (
                                    <>
                                      <Unlock className="h-3.5 w-3.5" />
                                      <span>Mở khóa</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingAccount(account)}
                                  disabled={isBusy || isSelf}
                                  title={
                                    isSelf
                                      ? 'Không thể xóa tài khoản đang đăng nhập'
                                      : 'Xóa tài khoản'
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 transition hover:border-rose-200 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  <span>Xóa</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards */}
                <div className="divide-y divide-slate-100 md:hidden">
                  {filteredAccounts.map((account) => {
                    const isSelf = account.username === user.username;
                    const isBusy = busyUsername === account.username;
                    const roleInfo = ROLE_META[account.role];
                    return (
                      <div key={account.username} className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-bold text-slate-900">
                                {account.displayName}
                              </span>
                              {isSelf ? (
                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                  Bạn
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-0.5 font-mono text-xs text-slate-500">
                              @{account.username}
                            </div>
                          </div>

                          <span
                            className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              account.active
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-rose-200 bg-rose-50 text-rose-700'
                            }`}
                          >
                            {account.active ? 'Hoạt động' : 'Đã khóa'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-500">Vai trò:</span>
                          <select
                            value={account.role}
                            disabled={isBusy || isSelf}
                            aria-label={`Vai trò của ${account.username}`}
                            onChange={(e) =>
                              void handleQuickRoleChange(account, e.target.value as UserRole)
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold outline-none disabled:opacity-70 ${roleInfo.badgeClass}`}
                          >
                            <option value="admin">Quản trị viên</option>
                            <option value="treasurer">Thủ quỹ</option>
                            <option value="staff">Điểm danh</option>
                          </select>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditUserModal(account)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            <span>Sửa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setResettingAccount(account)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            <span>Đổi MK</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleToggleUserActive(account)}
                            disabled={isBusy || isSelf}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-45 ${
                              account.active
                                ? 'border-slate-200 bg-white text-slate-700'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {account.active ? (
                              <>
                                <Lock className="h-3.5 w-3.5" />
                                <span>Khóa</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3.5 w-3.5" />
                                <span>Mở</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingAccount(account)}
                            disabled={isBusy || isSelf}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-45"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* Section 3: Trạng thái kết nối & Cấu hình */}
          <ConnectionStatusCard />
        </>
      )}

      {/* Member Modals */}
      <MemberFormModal
        open={memberModalOpen}
        member={editingMember}
        submitting={memberSubmitting}
        onClose={() => {
          if (!memberSubmitting) {
            setMemberModalOpen(false);
            setEditingMember(null);
          }
        }}
        onSubmit={handleSaveMember}
      />

      <MemberDeleteModal
        member={deletingMember}
        submitting={memberSubmitting}
        onClose={() => {
          if (!memberSubmitting) setDeletingMember(null);
        }}
        onConfirm={handleDeleteMember}
      />

      {/* User Modals */}
      <UserFormModal
        open={userModalOpen}
        account={editingAccount}
        isSelf={Boolean(editingAccount && editingAccount.username === user.username)}
        submitting={userSubmitting}
        onClose={() => {
          if (!userSubmitting) {
            setUserModalOpen(false);
            setEditingAccount(null);
          }
        }}
        onSubmit={handleSaveUser}
      />

      <ResetPasswordModal
        account={resettingAccount}
        submitting={userSubmitting}
        onClose={() => {
          if (!userSubmitting) setResettingAccount(null);
        }}
        onConfirm={handleResetPassword}
      />

      <UserDeleteModal
        account={deletingAccount}
        submitting={userSubmitting}
        onClose={() => {
          if (!userSubmitting) setDeletingAccount(null);
        }}
        onConfirm={handleDeleteUser}
      />
    </div>
  );
}

export default AdminPage;
