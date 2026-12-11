import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  ClipboardCheck,
  LogOut,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isMockMode } from '../services/api';
import { UserRole } from '../types';

interface NavItem {
  to: string;
  label: string;
  Icon: React.FC<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/attendance', label: 'Điểm danh', Icon: ClipboardCheck },
  { to: '/fund', label: 'Quỹ CLB', Icon: Wallet },
  { to: '/admin', label: 'Quản trị', Icon: ShieldCheck, adminOnly: true },
];

const ROLE_META: Record<UserRole, { label: string; badgeClass: string }> = {
  admin: {
    label: 'Quản trị viên',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  },
  treasurer: {
    label: 'Thủ quỹ',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  staff: {
    label: 'Điểm danh',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
};

export interface AppLayoutProps {
  children?: React.ReactNode;
}

/**
 * Responsive application shell:
 * - Desktop (>=1024px): Fixed left sidebar
 * - Tablet (768px-1023px): Compact topbar with horizontal nav
 * - Mobile (<768px): Compact top status header + fixed bottom navigation bar
 */
export const AppLayout: React.FC<AppLayoutProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const mockMode = isMockMode();
  const visibleNavItems = NAV_ITEMS.filter((item) => !item.adminOnly || user?.role === 'admin');
  const roleInfo = user ? ROLE_META[user.role] : ROLE_META.staff;

  const modeBadge = (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
        mockMode
          ? 'border-amber-200 bg-amber-50 text-amber-700'
          : 'border-emerald-200 bg-emerald-50 text-emerald-700'
      }`}
      title={mockMode ? 'Đang chạy dữ liệu mẫu cục bộ' : 'Đang kết nối Google Apps Script'}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${mockMode ? 'bg-amber-500' : 'bg-emerald-500'}`}
      />
      {mockMode ? 'Mock Mode' : 'Live API'}
    </span>
  );

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Desktop Left Sidebar (>= 1024px) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white">
        <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-bold tracking-tight text-slate-900">CLB HMC</div>
            <div className="truncate text-xs text-slate-500">Điểm danh &amp; Quỹ CLB</div>
          </div>
        </div>

        <nav className="flex-1 space-y-1.5 px-3 py-4" aria-label="Điều hướng chính">
          {visibleNavItems.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 shadow-sm ring-1 ring-indigo-200/70'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="space-y-3 border-t border-slate-100 p-4">
          <div className="flex items-center justify-between gap-2">{modeBadge}</div>

          {user ? (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
              <div className="truncate text-sm font-semibold text-slate-900">
                {user.displayName}
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${roleInfo.badgeClass}`}
                >
                  {roleInfo.label}
                </span>
                <span className="truncate text-xs text-slate-400">@{user.username}</span>
              </div>
            </div>
          ) : null}

          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Tablet Compact Topbar (768px - 1023px) */}
      <header className="sticky top-0 z-30 hidden border-b border-slate-200 bg-white/95 backdrop-blur md:flex lg:hidden">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <span className="truncate text-sm font-bold text-slate-900">CLB HMC</span>
            {modeBadge}
          </div>

          <nav className="flex items-center gap-1" aria-label="Điều hướng tablet">
            {visibleNavItems.map(({ to, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="flex min-w-0 items-center gap-2">
            {user ? (
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="max-w-[110px] truncate text-xs font-semibold text-slate-800">
                  {user.displayName}
                </span>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${roleInfo.badgeClass}`}
                >
                  {roleInfo.label}
                </span>
              </div>
            ) : null}
            <button
              type="button"
              onClick={logout}
              title="Đăng xuất"
              aria-label="Đăng xuất"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Thoát</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Header (< 768px) */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold text-slate-900">CLB HMC</span>
              {modeBadge}
            </div>
            {user ? (
              <div className="mt-0.5 flex items-center gap-1.5">
                <span className="max-w-[125px] truncate text-xs font-medium text-slate-700">
                  {user.displayName}
                </span>
                <span
                  className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none ${roleInfo.badgeClass}`}
                >
                  {roleInfo.label}
                </span>
              </div>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          aria-label="Đăng xuất"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition active:bg-rose-50 active:text-rose-700"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Đăng xuất</span>
        </button>
      </header>

      {/* Main Content Area */}
      <div className="lg:pl-64">
        <main className="mx-auto w-full max-w-6xl px-3 pb-24 pt-4 sm:px-5 md:pb-8 md:pt-6">
          {children ?? <Outlet />}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (< 768px) */}
      <nav
        aria-label="Điều hướng di động"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      >
        <div
          className={`grid h-16 ${
            visibleNavItems.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
          }`}
        >
          {visibleNavItems.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-1 px-2 text-xs font-semibold transition ${
                  isActive
                    ? 'text-indigo-600'
                    : 'text-slate-500 hover:text-slate-800'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full transition ${
                      isActive ? 'bg-indigo-50 text-indigo-600' : ''
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="truncate">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
};

export default AppLayout;
