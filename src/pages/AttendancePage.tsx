import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  History,
  Loader2,
  RotateCcw,
  Save,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import { AttendanceRecord, AttendanceStatus, Member } from '../types';
import {
  formatDisplayDate,
  formatDisplayDateTime,
  getTodayIsoDate,
  isValidIsoDate,
  matchesVietnameseSearch,
} from '../utils/format';
import { useToast } from '../components/Toast';
import { AttendanceSummaryModal } from '../components/attendance/AttendanceSummaryModal';
import {
  ATTENDANCE_STATUS_OPTIONS,
  isAbsentStatus,
  MemberAttendanceDraft,
} from '../components/attendance/attendanceUtils';

function mergeMembersAndRecords(
  members: Member[],
  records: AttendanceRecord[],
): MemberAttendanceDraft[] {
  const recordMap = new Map<string, AttendanceRecord>();
  for (const record of records) {
    recordMap.set(record.memberId, record);
  }

  const drafts: MemberAttendanceDraft[] = [];
  const seenIds = new Set<string>();

  for (const member of members) {
    seenIds.add(member.id);
    const existing = recordMap.get(member.id);
    if (existing) {
      drafts.push({
        memberId: member.id,
        memberName: member.fullName,
        className: member.className,
        position: member.position,
        status: existing.status,
        reason: existing.reason ?? '',
        recordedBy: existing.recordedBy,
        updatedAt: existing.updatedAt,
      });
    } else {
      drafts.push({
        memberId: member.id,
        memberName: member.fullName,
        className: member.className,
        position: member.position,
        status: 'present',
        reason: '',
      });
    }
  }

  for (const record of records) {
    if (!seenIds.has(record.memberId)) {
      drafts.push({
        memberId: record.memberId,
        memberName: record.memberName,
        className: record.className,
        position: 'Thành viên',
        status: record.status,
        reason: record.reason ?? '',
        recordedBy: record.recordedBy,
        updatedAt: record.updatedAt,
      });
    }
  }

  return drafts;
}

export function AttendancePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'admin';

  const todayDate = getTodayIsoDate();
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<MemberAttendanceDraft[]>([]);
  const [hasSavedSession, setHasSavedSession] = useState<boolean>(false);
  const [lastUpdatedInfo, setLastUpdatedInfo] = useState<{
    recordedBy: string;
    updatedAt: string;
  } | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<
    Record<string, string>
  >({});
  const [isDirty, setIsDirty] = useState<boolean>(false);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [summaryOpen, setSummaryOpen] = useState<boolean>(false);

  const reasonInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingFocusMemberIdRef = useRef<string | null>(null);
  const activeRequestIdRef = useRef<number>(0);

  const loadAttendanceForDate = useCallback(
    async (targetDate: string) => {
      if (!isValidIsoDate(targetDate)) return;
      const requestId = ++activeRequestIdRef.current;

      setLoading(true);
      setLoadError(null);
      setFormError(null);
      setValidationErrors({});

      try {
        const [membersRes, attendanceRes] = await Promise.all([
          api.members.list({ includeInactive: false }),
          api.attendance.getByDate({ date: targetDate }),
        ]);

        if (requestId !== activeRequestIdRef.current) return;

        const merged = mergeMembersAndRecords(
          membersRes.members,
          attendanceRes.records,
        );
        setDrafts(merged);
        setAvailableDates(attendanceRes.availableDates);
        setHasSavedSession(attendanceRes.records.length > 0);
        setIsDirty(false);

        const latestRecord = attendanceRes.records[0];
        if (latestRecord?.updatedAt) {
          setLastUpdatedInfo({
            recordedBy: latestRecord.recordedBy,
            updatedAt: latestRecord.updatedAt,
          });
        } else {
          setLastUpdatedInfo(null);
        }
      } catch (error) {
        if (requestId !== activeRequestIdRef.current) return;
        const message =
          error instanceof ApiError
            ? error.message
            : 'Không thể tải dữ liệu điểm danh. Vui lòng thử lại.';
        setLoadError(message);
        showToast(message, 'error');
      } finally {
        if (requestId === activeRequestIdRef.current) {
          setLoading(false);
        }
      }
    },
    [showToast],
  );

  useEffect(() => {
    void loadAttendanceForDate(selectedDate);
  }, [selectedDate, loadAttendanceForDate]);

  useEffect(() => {
    const memberId = pendingFocusMemberIdRef.current;
    if (!memberId) return;
    pendingFocusMemberIdRef.current = null;
    const inputEl = reasonInputRefs.current[memberId];
    if (inputEl) {
      inputEl.focus();
    }
  });

  const uniqueClasses = useMemo(() => {
    const classes = new Set<string>();
    for (const draft of drafts) {
      if (draft.className.trim()) {
        classes.add(draft.className.trim());
      }
    }
    return Array.from(classes).sort((a, b) =>
      a.localeCompare(b, 'vi', { numeric: true }),
    );
  }, [drafts]);

  const filteredDrafts = useMemo(() => {
    return drafts.filter((draft) => {
      if (classFilter !== 'ALL' && draft.className !== classFilter) {
        return false;
      }
      if (!matchesVietnameseSearch(draft.memberName, searchQuery)) {
        return false;
      }
      return true;
    });
  }, [drafts, classFilter, searchQuery]);

  const statusCounts = useMemo(() => {
    let present = 0;
    let absentExcused = 0;
    let absentUnexcused = 0;
    let late = 0;

    for (const draft of drafts) {
      if (draft.status === 'present') present += 1;
      else if (draft.status === 'absent_excused') absentExcused += 1;
      else if (draft.status === 'absent_unexcused') absentUnexcused += 1;
      else if (draft.status === 'late') late += 1;
    }

    return {
      total: drafts.length,
      present,
      absentExcused,
      absentUnexcused,
      late,
    };
  }, [drafts]);

  const handleDateChange = (nextDate: string) => {
    if (!nextDate || !isValidIsoDate(nextDate)) return;
    setSelectedDate(nextDate);
  };

  const handleStatusChange = (
    memberId: string,
    nextStatus: AttendanceStatus,
  ) => {
    setDrafts((prev) =>
      prev.map((item) => {
        if (item.memberId !== memberId) return item;
        return {
          ...item,
          status: nextStatus,
          reason: nextStatus === 'present' ? '' : item.reason,
        };
      }),
    );
    setIsDirty(true);
    setFormError(null);

    if (nextStatus === 'present' || nextStatus === 'late') {
      setValidationErrors((prev) => {
        if (!prev[memberId]) return prev;
        const next = { ...prev };
        delete next[memberId];
        return next;
      });
    }

    if (isAbsentStatus(nextStatus)) {
      pendingFocusMemberIdRef.current = memberId;
    }
  };

  const handleReasonChange = (memberId: string, nextReason: string) => {
    setDrafts((prev) =>
      prev.map((item) =>
        item.memberId === memberId ? { ...item, reason: nextReason } : item,
      ),
    );
    setIsDirty(true);

    if (nextReason.trim()) {
      setValidationErrors((prev) => {
        if (!prev[memberId]) return prev;
        const next = { ...prev };
        delete next[memberId];
        return next;
      });
      setFormError(null);
    }
  };

  const handleMarkAllPresent = () => {
    setDrafts((prev) =>
      prev.map((item) => ({
        ...item,
        status: 'present',
        reason: '',
      })),
    );
    setValidationErrors({});
    setFormError(null);
    setIsDirty(true);
    showToast('Đã đặt toàn bộ thành viên về trạng thái Có mặt', 'info');
  };

  const handleSave = async () => {
    if (drafts.length === 0) {
      showToast('Không có thành viên nào để lưu điểm danh', 'error');
      return;
    }

    if (!isAdmin) {
      const missingReasons = drafts.filter(
        (d) => isAbsentStatus(d.status) && !d.reason.trim(),
      );
      if (missingReasons.length > 0) {
        const nextErrors: Record<string, string> = {};
        for (const item of missingReasons) {
          nextErrors[item.memberId] = 'Vui lòng nhập lý do vắng';
        }
        setValidationErrors(nextErrors);

        const previewNames = missingReasons
          .slice(0, 3)
          .map((m) => m.memberName)
          .join(', ');
        const suffix =
          missingReasons.length > 3
            ? ` và ${missingReasons.length - 3} thành viên khác`
            : '';
        const errMsg = `Vui lòng nhập lý do vắng cho: ${previewNames}${suffix}`;
        setFormError(errMsg);
        showToast(errMsg, 'error');

        const firstInvalid = missingReasons[0];
        const firstInput = reasonInputRefs.current[firstInvalid.memberId];
        if (firstInput) {
          firstInput.focus();
        } else {
          // If hidden by active filter, reset filters so user sees and focuses the missing item
          setSearchQuery('');
          setClassFilter('ALL');
          pendingFocusMemberIdRef.current = firstInvalid.memberId;
        }
        return;
      }
    }

    setSaving(true);
    setFormError(null);
    setValidationErrors({});

    try {
      const response = await api.attendance.saveBatch({
        date: selectedDate,
        records: drafts.map((d) => ({
          memberId: d.memberId,
          status: d.status,
          reason: d.status === 'present' ? '' : d.reason.trim(),
        })),
      });

      setAvailableDates(response.availableDates);
      setHasSavedSession(true);
      setIsDirty(false);

      const savedMap = new Map(response.records.map((r) => [r.memberId, r]));
      setDrafts((prev) =>
        prev.map((d) => {
          const saved = savedMap.get(d.memberId);
          return saved
            ? {
                ...d,
                status: saved.status,
                reason: saved.reason ?? '',
                recordedBy: saved.recordedBy,
                updatedAt: saved.updatedAt,
              }
            : d;
        }),
      );

      const latest = response.records[0];
      if (latest?.updatedAt) {
        setLastUpdatedInfo({
          recordedBy: latest.recordedBy,
          updatedAt: latest.updatedAt,
        });
      }

      showToast(
        `Đã lưu điểm danh ngày ${formatDisplayDate(selectedDate)} thành công!`,
        'success',
      );
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : 'Không thể lưu điểm danh. Vui lòng thử lại.';
      setFormError(message);
      showToast(message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full max-w-full overflow-x-hidden space-y-4 sm:space-y-5 pb-6">
      {/* Page Header & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Điểm danh CLB HMC
            </h1>
            {hasSavedSession ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Đã lưu
              </span>
            ) : (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                Buổi mới
              </span>
            )}
            {isDirty && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                Chưa lưu thay đổi
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {lastUpdatedInfo
              ? `Cập nhật gần nhất: ${formatDisplayDateTime(lastUpdatedInfo.updatedAt)} bởi ${lastUpdatedInfo.recordedBy}`
              : isAdmin
                ? 'Chọn trạng thái điểm danh cho từng thành viên (Admin có thể bỏ qua lý do).'
                : 'Chọn trạng thái điểm danh. Thành viên vắng phải có lý do trước khi lưu.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSummaryOpen(true)}
            disabled={loading || drafts.length === 0}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-sm font-semibold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            <ClipboardList className="w-4 h-4 shrink-0" />
            <span>Tổng kết buổi điểm danh</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={loading || saving || drafts.length === 0}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            ) : (
              <Save className="w-4 h-4 shrink-0" />
            )}
            <span>{saving ? 'Đang lưu...' : 'Lưu điểm danh'}</span>
          </button>
        </div>
      </div>

      {/* Date Picker & Saved Dates + Search & Class Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Date Input */}
          <div className="min-w-0">
            <label
              htmlFor="attendance-date-input"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Ngày điểm danh
            </label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="attendance-date-input"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
                />
              </div>
              {selectedDate !== todayDate && (
                <button
                  type="button"
                  onClick={() => handleDateChange(todayDate)}
                  className="px-2.5 py-2 rounded-xl text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 shrink-0"
                >
                  Hôm nay
                </button>
              )}
            </div>
          </div>

          {/* Available Dates Selector */}
          <div className="min-w-0">
            <label
              htmlFor="attendance-saved-dates"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Xem lại ngày đã lưu
            </label>
            <div className="relative">
              <History className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="attendance-saved-dates"
                aria-label="Chọn ngày đã lưu"
                value={
                  availableDates.includes(selectedDate) ? selectedDate : ''
                }
                onChange={(e) => {
                  if (e.target.value) handleDateChange(e.target.value);
                }}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
              >
                <option value="">
                  {availableDates.length > 0
                    ? `-- Chọn ngày đã lưu (${availableDates.length}) --`
                    : '-- Chưa có ngày nào được lưu --'}
                </option>
                {availableDates.map((d) => (
                  <option key={d} value={d}>
                    {formatDisplayDate(d)} ({d})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Searchbar */}
          <div className="min-w-0">
            <label
              htmlFor="attendance-search-input"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Tìm kiếm thành viên
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="attendance-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên (có dấu / không dấu)..."
                aria-label="Tìm kiếm thành viên"
                className="w-full pl-9 pr-8 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Class Filter */}
          <div className="min-w-0">
            <label
              htmlFor="attendance-class-filter"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Lọc theo lớp
            </label>
            <div className="relative">
              <Users className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="attendance-class-filter"
                aria-label="Lọc theo lớp"
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none transition-all"
              >
                <option value="ALL">Tất cả lớp ({drafts.length})</option>
                {uniqueClasses.map((cls) => (
                  <option key={cls} value={cls}>
                    Lớp {cls}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Live Counts Strip + Quick Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
              Tổng: {statusCounts.total}
            </span>
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
              Có mặt: {statusCounts.present}
            </span>
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-medium">
              Vắng CP: {statusCounts.absentExcused}
            </span>
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-medium">
              Vắng KP: {statusCounts.absentUnexcused}
            </span>
            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-medium">
              Muộn: {statusCounts.late}
            </span>
          </div>

          <button
            type="button"
            onClick={handleMarkAllPresent}
            disabled={loading || drafts.length === 0}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 border border-slate-200 transition-colors disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt tất cả Có mặt
          </button>
        </div>
      </div>

      {/* Error Banners */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadAttendanceForDate(selectedDate)}
            className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 self-start sm:self-auto shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 shadow-sm"
        >
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 font-medium">{formError}</div>
        </div>
      )}

      {/* Attendance List / Responsive Cards & Desktop Grid */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-indigo-600" />
          <p className="text-sm font-medium">Đang tải danh sách điểm danh...</p>
        </div>
      ) : drafts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center text-slate-500 text-sm">
          Chưa có thành viên hoạt động nào trong danh sách CLB.
        </div>
      ) : filteredDrafts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-2">
          <p className="text-sm text-slate-600 font-medium">
            Không tìm thấy thành viên phù hợp với bộ lọc hiện tại.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setClassFilter('ALL');
            }}
            className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
          >
            Xóa bộ lọc
          </button>
        </div>
      ) : (
        <div className="space-y-2.5 md:space-y-0 md:bg-white md:rounded-2xl md:border md:border-slate-200 md:shadow-sm md:overflow-hidden">
          {/* Desktop Table Header (>= 768px) */}
          <div className="hidden md:grid md:grid-cols-12 gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <div className="col-span-4">Thành viên</div>
            <div className="col-span-5">Trạng thái</div>
            <div className="col-span-3">Lý do</div>
          </div>

          {/* Unified Responsive Member Rows (Touch Card on <768px, Grid Row on >=768px) */}
          <div className="space-y-2.5 md:space-y-0 md:divide-y md:divide-slate-100">
            {filteredDrafts.map((member, index) => {
              const showReasonInput = member.status !== 'present';
              const absentSelected = isAbsentStatus(member.status);
              const reasonRequired = absentSelected && !isAdmin;
              const fieldError = validationErrors[member.memberId];

              return (
                <div
                  key={member.memberId}
                  data-member-id={member.memberId}
                  className={`bg-white rounded-2xl md:rounded-none border md:border-0 p-3.5 sm:p-4 md:grid md:grid-cols-12 md:items-start md:gap-3 transition-colors ${
                    fieldError
                      ? 'border-rose-300 bg-rose-50/40 md:bg-rose-50/30'
                      : 'border-slate-200 hover:bg-slate-50/60'
                  }`}
                >
                  {/* Member Info */}
                  <div className="md:col-span-4 min-w-0 mb-3 md:mb-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-medium text-slate-400 tabular-nums">
                            {index + 1}.
                          </span>
                          <span className="font-semibold text-slate-900 text-sm sm:text-base truncate">
                            {member.memberName}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-100">
                            {member.className}
                          </span>
                          {member.position && (
                            <span className="text-xs text-slate-500">
                              {member.position}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4 Quick Status Buttons */}
                  <div className="md:col-span-5 min-w-0">
                    <div
                      className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
                      role="group"
                      aria-label={`Trạng thái điểm danh cho ${member.memberName}`}
                    >
                      {ATTENDANCE_STATUS_OPTIONS.map((opt) => {
                        const isSelected = member.status === opt.status;
                        return (
                          <button
                            key={opt.status}
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() =>
                              handleStatusChange(member.memberId, opt.status)
                            }
                            className={`px-2 py-2.5 md:py-2 rounded-xl text-xs font-semibold border transition-all text-center select-none touch-manipulation ${
                              isSelected ? opt.activeClass : opt.idleClass
                            }`}
                          >
                            {opt.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Reason Input (shown for absent_excused, absent_unexcused, late) */}
                  <div className="md:col-span-3 min-w-0 mt-2.5 md:mt-0">
                    {showReasonInput ? (
                      <div>
                        <input
                          ref={(el) => {
                            reasonInputRefs.current[member.memberId] = el;
                          }}
                          type="text"
                          value={member.reason}
                          onChange={(e) =>
                            handleReasonChange(member.memberId, e.target.value)
                          }
                          aria-label={`Lý do cho ${member.memberName}`}
                          aria-required={reasonRequired}
                          aria-invalid={Boolean(fieldError)}
                          placeholder={
                            absentSelected
                              ? reasonRequired
                                ? 'Nhập lý do vắng (bắt buộc)...'
                                : 'Nhập lý do vắng (tùy chọn)...'
                              : 'Lý do đi muộn (tùy chọn)...'
                          }
                          className={`w-full px-3 py-2 text-xs sm:text-sm rounded-xl border outline-none transition-all ${
                            fieldError
                              ? 'border-rose-400 bg-white focus:border-rose-500 focus:ring-2 focus:ring-rose-100'
                              : 'border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'
                          }`}
                        />
                        {fieldError ? (
                          <p className="text-xs text-rose-600 font-medium mt-1">
                            {fieldError}
                          </p>
                        ) : reasonRequired && !member.reason.trim() ? (
                          <p className="text-[11px] text-rose-500 mt-1">
                            * Bắt buộc nhập lý do khi vắng
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <div className="hidden md:flex items-center h-9 text-xs text-slate-400 italic">
                        Không cần lý do
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Summary Modal */}
      <AttendanceSummaryModal
        open={summaryOpen}
        date={selectedDate}
        drafts={drafts}
        onClose={() => setSummaryOpen(false)}
      />
    </div>
  );
}

export default AttendancePage;
