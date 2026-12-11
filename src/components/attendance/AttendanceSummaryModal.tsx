import React, { useEffect, useMemo, useState } from 'react';
import { Clock, UserX, X, Users } from 'lucide-react';
import { formatDisplayDate } from '../../utils/format';
import {
  buildAttendanceSummaryByClass,
  getAbsenceLabel,
  MemberAttendanceDraft,
} from './attendanceUtils';

type SummaryTab = 'all' | 'absent' | 'late';

export interface AttendanceSummaryModalProps {
  open: boolean;
  date: string;
  drafts: MemberAttendanceDraft[];
  onClose: () => void;
}

export const AttendanceSummaryModal: React.FC<AttendanceSummaryModalProps> = ({
  open,
  date,
  drafts,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<SummaryTab>('all');

  useEffect(() => {
    if (!open) return;
    setActiveTab('all');
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  const { absentGroups, lateGroups, counts } = useMemo(
    () => buildAttendanceSummaryByClass(drafts),
    [drafts],
  );

  if (!open) return null;

  const totalAbsent = counts.absentExcused + counts.absentUnexcused;
  const showAbsent = activeTab === 'all' || activeTab === 'absent';
  const showLate = activeTab === 'all' || activeTab === 'late';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="attendance-summary-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90dvh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="min-w-0">
            <h2
              id="attendance-summary-title"
              className="text-lg font-bold text-slate-900 truncate"
            >
              Tổng kết buổi điểm danh
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Ngày {formatDisplayDate(date)} · Tổng {counts.total} thành viên
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tổng kết"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Overview Badges + Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-3 border-b border-slate-100 space-y-3 bg-white">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2">
              <div className="text-emerald-700 font-medium">Có mặt</div>
              <div className="text-base font-bold text-emerald-800">
                {counts.present}
              </div>
            </div>
            <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2">
              <div className="text-blue-700 font-medium">Vắng có phép</div>
              <div className="text-base font-bold text-blue-800">
                {counts.absentExcused}
              </div>
            </div>
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2">
              <div className="text-rose-700 font-medium">Vắng không phép</div>
              <div className="text-base font-bold text-rose-800">
                {counts.absentUnexcused}
              </div>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
              <div className="text-amber-700 font-medium">Đi muộn</div>
              <div className="text-base font-bold text-amber-800">
                {counts.late}
              </div>
            </div>
          </div>

          <div
            className="flex flex-wrap gap-1.5"
            role="tablist"
            aria-label="Mục tổng kết"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'all'}
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                activeTab === 'all'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Tất cả ({totalAbsent + counts.late})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'absent'}
              onClick={() => setActiveTab('absent')}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                activeTab === 'absent'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Vắng theo lớp ({totalAbsent})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'late'}
              onClick={() => setActiveTab('late')}
              className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors ${
                activeTab === 'late'
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              Đi muộn cuối buổi ({counts.late})
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-6">
          {showAbsent && (
            <section aria-labelledby="section-absent-by-class">
              <div className="flex items-center gap-2 mb-3">
                <UserX className="w-4 h-4 text-rose-600 shrink-0" />
                <h3
                  id="section-absent-by-class"
                  className="text-sm sm:text-base font-bold text-slate-900"
                >
                  Vắng theo lớp ({totalAbsent})
                </h3>
              </div>

              {absentGroups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">
                  Không có thành viên nào vắng trong buổi này.
                </div>
              ) : (
                <div className="space-y-3">
                  {absentGroups.map((group) => (
                    <div
                      key={`absent-${group.className}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 overflow-hidden"
                    >
                      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-100 border-b border-slate-200">
                        <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-800">
                          <Users className="w-3.5 h-3.5 text-indigo-600" />
                          Lớp {group.className}
                        </span>
                        <span className="text-xs font-medium text-slate-600">
                          {group.items.length} vắng
                        </span>
                      </div>
                      <ul className="divide-y divide-slate-200/70 bg-white">
                        {group.items.map((item) => {
                          const isExcused = item.status === 'absent_excused';
                          const cleanReason = item.reason.trim();
                          return (
                            <li
                              key={`absent-item-${item.memberId}`}
                              className="px-3.5 py-2.5 text-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="font-semibold text-slate-900">
                                  {item.memberName}
                                </span>
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${
                                    isExcused
                                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                                      : 'bg-rose-50 text-rose-700 border-rose-200'
                                  }`}
                                >
                                  {getAbsenceLabel(item.status)}
                                </span>
                                <span className="text-slate-600 break-words">
                                  — Lý do:{' '}
                                  <span className="text-slate-800">
                                    {cleanReason || 'Chưa ghi lý do'}
                                  </span>
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {showLate && (
            <section aria-labelledby="section-late-by-class">
              <div className="flex items-center gap-2 mb-3">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <h3
                  id="section-late-by-class"
                  className="text-sm sm:text-base font-bold text-slate-900"
                >
                  Đi muộn cuối buổi theo lớp ({counts.late})
                </h3>
              </div>

              {lateGroups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-sm text-slate-500">
                  Không có thành viên nào đi muộn trong buổi này.
                </div>
              ) : (
                <div className="space-y-3">
                  {lateGroups.map((group) => (
                    <div
                      key={`late-${group.className}`}
                      className="rounded-xl border border-amber-200/80 bg-amber-50/30 overflow-hidden"
                    >
                      <div className="flex items-center justify-between px-3.5 py-2 bg-amber-50 border-b border-amber-200/70">
                        <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-800">
                          <Users className="w-3.5 h-3.5 text-amber-600" />
                          Lớp {group.className}
                        </span>
                        <span className="text-xs font-medium text-amber-800">
                          {group.items.length} đi muộn
                        </span>
                      </div>
                      <ul className="divide-y divide-amber-100 bg-white">
                        {group.items.map((item) => {
                          const cleanReason = item.reason.trim();
                          return (
                            <li
                              key={`late-item-${item.memberId}`}
                              className="px-3.5 py-2.5 text-sm flex flex-wrap items-center gap-2"
                            >
                              <span className="font-semibold text-slate-900">
                                {item.memberName}
                              </span>
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                Đi muộn
                              </span>
                              {cleanReason && (
                                <span className="text-slate-600 break-words">
                                  — Lý do:{' '}
                                  <span className="text-slate-800">
                                    {cleanReason}
                                  </span>
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold bg-slate-800 text-white hover:bg-slate-900 transition-colors"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default AttendanceSummaryModal;
