import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Loader2, RefreshCw, Server, Wifi, WifiOff } from 'lucide-react';
import { api, getApiBaseUrl, isMockMode } from '../../services/api';
import { useToast } from '../Toast';

/**
 * Displays backend connection mode (Mock API vs live Google Apps Script),
 * endpoint configuration, a live connectivity check, and setup reminder for gas/SETUP_GUIDE.md.
 */
export const ConnectionStatusCard: React.FC = () => {
  const { showToast } = useToast();
  const mockMode = isMockMode();
  const apiBaseUrl = getApiBaseUrl();

  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<{
    ok: boolean;
    message: string;
    checkedAt: string;
  } | null>(null);

  const handleTestConnection = async () => {
    setChecking(true);
    const start = Date.now();
    try {
      const { user } = await api.auth.me();
      const elapsed = Date.now() - start;
      const msg = mockMode
        ? `Mock API hoạt động bình thường (${elapsed}ms · @${user.username})`
        : `Kết nối Google Apps Script thành công (${elapsed}ms · @${user.username})`;
      setCheckResult({
        ok: true,
        message: msg,
        checkedAt: new Date().toLocaleTimeString('vi-VN'),
      });
      showToast(msg, 'success');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Không thể kiểm tra kết nối';
      setCheckResult({
        ok: false,
        message: errMsg,
        checkedAt: new Date().toLocaleTimeString('vi-VN'),
      });
      showToast(errMsg, 'error');
    } finally {
      setChecking(false);
    }
  };

  return (
    <section
      aria-labelledby="admin-connection-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              mockMode ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
            }`}
          >
            {mockMode ? <WifiOff className="h-5 w-5" /> : <Wifi className="h-5 w-5" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="admin-connection-heading" className="text-base font-bold text-slate-900">
                Trạng thái kết nối &amp; Cấu hình
              </h2>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  mockMode
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    mockMode ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                />
                {mockMode ? 'Chế độ Mock API' : 'Google Apps Script (Live API)'}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {mockMode
                ? 'Ứng dụng đang dùng dữ liệu mẫu cục bộ (localStorage) để phát triển & kiểm thử.'
                : 'Ứng dụng đang đồng bộ dữ liệu trực tiếp với Google Sheets thông qua Apps Script.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleTestConnection()}
          disabled={checking}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-60"
        >
          {checking ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          <span>Kiểm tra kết nối</span>
        </button>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Server className="h-3.5 w-3.5" />
            <span>Endpoint Google Apps Script (VITE_API_URL)</span>
          </div>
          <p className="mt-1.5 break-all font-mono text-xs text-slate-800">
            {apiBaseUrl || 'Chưa cấu hình (đang trống — tự động bật Mock API)'}
          </p>
          {checkResult ? (
            <div
              className={`mt-2.5 flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                checkResult.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {checkResult.message} ({checkResult.checkedAt})
              </span>
            </div>
          ) : null}
        </div>

        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-indigo-700">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Hướng dẫn kết nối Google Sheets (5 phút)</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
            Xem chi tiết từng bước trong file{' '}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 ring-1 ring-indigo-200/70">
              gas/SETUP_GUIDE.md
            </code>
            : dán <code className="font-mono font-semibold">gas/Code.gs</code> vào Apps Script,
            chạy hàm <code className="font-mono font-semibold">setupDatabase</code>, deploy Web App (
            <em>Execute as: Me</em>, <em>Who has access: Anyone</em>) và gắn URL{' '}
            <code className="font-mono font-semibold">/exec</code> vào biến{' '}
            <code className="font-mono font-semibold">VITE_API_URL</code>.
          </p>
        </div>
      </div>
    </section>
  );
};
