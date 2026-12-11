import React, { FormEvent, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Sparkles,
  User,
} from 'lucide-react';
import { FullPageLoader, LoadingSpinner } from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { ApiError, isMockMode } from '../services/api';

interface DemoAccount {
  label: string;
  roleText: string;
  username: string;
  password: string;
  chipClass: string;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    label: 'Quản trị viên',
    roleText: 'Toàn quyền',
    username: 'admin',
    password: 'admin123',
    chipClass: 'border-indigo-200 bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100',
  },
  {
    label: 'Thủ quỹ',
    roleText: 'Thu / Chi quỹ',
    username: 'treasurer',
    password: 'treasurer123',
    chipClass: 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100',
  },
  {
    label: 'Điểm danh',
    roleText: 'Điểm danh & Xem quỹ',
    username: 'staff',
    password: 'staff123',
    chipClass: 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100',
  },
];

export function LoginPage(): React.ReactElement {
  const { isAuthenticated, loading: authLoading, login } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const mockMode = isMockMode();
  const fromPath = (location.state as { from?: string } | null)?.from || '/attendance';

  if (authLoading) {
    return <FullPageLoader label="Đang kiểm tra phiên đăng nhập..." />;
  }

  if (isAuthenticated) {
    return <Navigate to={fromPath} replace />;
  }

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmedUser = username.trim();

    if (!trimmedUser) {
      setErrorMsg('Vui lòng nhập tên đăng nhập.');
      return;
    }
    if (!password) {
      setErrorMsg('Vui lòng nhập mật khẩu.');
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    try {
      const loggedIn = await login({ username: trimmedUser, password });
      showToast(`Chào mừng ${loggedIn.displayName}!`, 'success');
      navigate(fromPath, { replace: true });
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.message
          : 'Đăng nhập thất bại. Vui lòng kiểm tra lại thông tin.';
      setErrorMsg(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickFill = (account: DemoAccount) => {
    setUsername(account.username);
    setPassword(account.password);
    setErrorMsg(null);
  };

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden bg-gradient-to-br from-slate-50 via-indigo-50/40 to-slate-100 px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {/* Branding Header */}
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-md shadow-indigo-600/20">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Câu lạc bộ HMC
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Hệ thống Điểm danh &amp; Quản lý Quỹ CLB
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-7">
          <div className="mb-5 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-slate-900">Đăng nhập</h2>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                mockMode
                  ? 'border-amber-200 bg-amber-50 text-amber-700'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  mockMode ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              {mockMode ? 'Chế độ Mock' : 'Google Sheets'}
            </span>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span className="min-w-0 flex-1 break-words">{errorMsg}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Tên đăng nhập
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Nhập tên đăng nhập"
                  disabled={submitting}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder-slate-400 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Nhập mật khẩu"
                  disabled={submitting}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-11 text-sm text-slate-900 placeholder-slate-400 transition focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <>
                  <LoadingSpinner size="sm" className="[&_svg]:text-white" />
                  <span>Đang đăng nhập...</span>
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  <span>Đăng nhập</span>
                </>
              )}
            </button>
          </form>

          {/* Demo credentials in Mock Mode */}
          {mockMode ? (
            <div className="mt-6 border-t border-slate-100 pt-5">
              <div className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <KeyRound className="h-3.5 w-3.5 text-indigo-500" />
                <span>Tài khoản dùng thử nhanh (Mock Mode)</span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => handleQuickFill(acc)}
                    className={`flex flex-col items-start rounded-xl border px-3 py-2 text-left transition ${acc.chipClass}`}
                  >
                    <span className="text-xs font-bold">{acc.label}</span>
                    <span className="mt-0.5 text-[11px] opacity-80">
                      {acc.username} / {acc.password}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default LoginPage;
